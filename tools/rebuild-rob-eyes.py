"""Rebuild Rob's painted eyes as separate eyeballs and lid blink shapes.

Run:
  git show a6a1aa7:public/riverquest/rob.glb > /tmp/rob-original.glb
  blender --background --factory-startup --python-exit-code 1 --python tools/rebuild-rob-eyes.py -- \\
    /tmp/rob-original.glb public/riverquest/rob.glb

Start from the unpunched original GLB. The shipped rebuild already has pivots.

The face looks toward -Y in Blender after glTF import. Character right is -X.
A tight screen mask of each painted opening is projected back onto the face
albedo. Iris and sclera texels inside that opening are punched with alpha clip,
so the sculpted lid rims stay. A dark socket fills each opening from behind,
and a separate eyeball sits just behind the lids. The rest-pose eye is baked
from the original painted look. Lid shape keys close over the balls.
"""
from __future__ import annotations

import math
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
SRC = Path(ARGV[0] if ARGV else "public/riverquest/rob.glb").resolve()
DST = Path(ARGV[1] if len(ARGV) > 1 else SRC).resolve()

RADIUS = 0.0126
RENDER = 1200
CAM_LOC = (0.0, -0.46, 1.693)
CAM_LENS = 70.0
# Screen windows around the painted openings, in the 1200 px reference render.
WINDOWS = {"Right": (340, 560, 530, 650), "Left": (690, 560, 910, 655)}
EYE_SIDE = {"Right": -1.0, "Left": 1.0}


def dilate(mask, n=1):
    out = mask.copy()
    for _ in range(n):
        nxt = out.copy()
        nxt[1:] |= out[:-1]
        nxt[:-1] |= out[1:]
        nxt[:, 1:] |= out[:, :-1]
        nxt[:, :-1] |= out[:, 1:]
        out = nxt
    return out


def erode(mask, n=1):
    out = mask.copy()
    for _ in range(n):
        nxt = out.copy()
        nxt[1:] &= out[:-1]
        nxt[:-1] &= out[1:]
        nxt[:, 1:] &= out[:, :-1]
        nxt[:, :-1] &= out[:, 1:]
        out = nxt
    return out


def fill_holes(mask):
    bg = ~mask
    seen = np.zeros_like(mask)
    hh, ww = mask.shape
    stack = [(0, x) for x in range(ww)] + [(hh - 1, x) for x in range(ww)]
    stack += [(y, 0) for y in range(hh)] + [(y, ww - 1) for y in range(hh)]
    while stack:
        y, x = stack.pop()
        if y < 0 or x < 0 or y >= hh or x >= ww or seen[y, x] or not bg[y, x]:
            continue
        seen[y, x] = True
        stack.extend(((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)))
    return mask | (bg & ~seen)


def largest(mask):
    seen = np.zeros_like(mask)
    best = []
    hh, ww = mask.shape
    ys, xs = np.where(mask)
    for y0, x0 in zip(ys, xs):
        if seen[y0, x0]:
            continue
        stack = [(int(y0), int(x0))]
        seen[y0, x0] = True
        comp = []
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < hh and 0 <= nx < ww and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(comp) > len(best):
            best = comp
    out = np.zeros_like(mask)
    for y, x in best:
        out[y, x] = True
    return out


def setup_camera():
    scene = bpy.context.scene
    scene.render.resolution_x = RENDER
    scene.render.resolution_y = RENDER
    scene.render.resolution_percentage = 100
    cam = bpy.data.objects.new("EyeCam", bpy.data.cameras.new("EyeCam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = CAM_LOC
    cam.rotation_euler = (1.5708, 0.0, 0.0)
    cam.data.lens = CAM_LENS
    bpy.context.view_layer.update()
    return cam


def render_reference(path: Path):
    scene = bpy.context.scene
    hidden = []
    for obj in scene.objects:
        if obj.type == "MESH" and obj.name != "HumanBaseMesh":
            hidden.append((obj, obj.hide_render))
            obj.hide_render = True
    scene.render.engine = "BLENDER_EEVEE"
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("EyeWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.58, 0.62, 1)
    bg.inputs[1].default_value = 1.1
    for name, rot, energy in (("EyeA", (1.15, 0, 0.5), 1.8), ("EyeB", (1.15, 0, -0.5), 1.8), ("EyeC", (0.3, 0, 0), 1.0)):
        lit = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
        lit.data.energy = energy
        scene.collection.objects.link(lit)
        lit.rotation_euler = rot
    scene.render.filepath = str(path)
    scene.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)
    for obj, was in hidden:
        obj.hide_render = was
    image = bpy.data.images.load(str(path))
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(RENDER, RENDER, 4)[::-1, :, :3]
    return pixels


def opening_mask(ref):
    """Tight painted openings. Peach lid skin and the lid crease stay."""
    lum = 0.30 * ref[..., 0] + 0.55 * ref[..., 1] + 0.15 * ref[..., 2]
    sat = ref.max(2) - ref.min(2)
    warm = ref[..., 0] - ref[..., 1]
    peach = (warm > 0.085) & (lum > 0.30) & (sat > 0.10)
    mask = np.zeros((RENDER, RENDER), dtype=bool)
    for name, (x0, y0, x1, y1) in WINDOWS.items():
        sl = (slice(y0, y1), slice(x0, x1))
        L, W, S, rgb = lum[sl], warm[sl], sat[sl], ref[sl]
        sclera = (L > 0.40) & (W < 0.09) & (rgb[..., 2] > 0.26) & (S < 0.22)
        iris = (L < 0.36) & (W < 0.045) & (S < 0.16)
        opening = largest(fill_holes(dilate(erode(dilate((sclera | iris) & ~peach[sl], 1), 1), 1)))
        # Drop the lash line, then grow back down only through eye paint.
        for x in range(opening.shape[1]):
            ys = np.where(opening[:, x])[0]
            if len(ys):
                opening[ys.min() : ys.min() + 2, x] = False
        grown = opening.copy()
        eye = ((L < 0.42) & (W < 0.06) & (S < 0.17)) | sclera
        lid = (W > 0.08) & (L > 0.28)
        for x in range(grown.shape[1]):
            ys = np.where(grown[:, x])[0]
            if len(ys) == 0:
                continue
            y = int(ys.max()) + 1
            steps = 0
            while y < grown.shape[0] and steps < 16:
                if lid[y, x] or not eye[y, x]:
                    break
                grown[y, x] = True
                y += 1
                steps += 1
            ys = np.where(grown[:, x])[0]
            if len(ys) >= 2:
                grown[ys.min() : ys.max() + 1, x] = True
        grown = fill_holes(grown) & ~peach[sl]
        grown = dilate(grown, 2) & ~peach[sl]
        grown = erode(dilate(grown, 1), 1)
        mask[sl] = grown
        print(name, "opening", int(grown.sum()))
    return mask, peach


def raster_face(face, width, height):
    me = face.data
    mw = face.matrix_world
    uv = me.uv_layers.active.data
    pos = np.zeros((height, width, 3), dtype=np.float32)
    hit = np.zeros((height, width), dtype=bool)
    me.calc_loop_triangles()
    for tri in me.loop_triangles:
        if me.polygons[tri.polygon_index].material_index != 0:
            continue
        uvs = []
        xyz = []
        for li, vi in zip(tri.loops, tri.vertices):
            u, v = uv[li].uv
            uvs.append((u * (width - 1), (1.0 - v) * (height - 1)))
            p = mw @ me.vertices[vi].co
            xyz.append((p.x, p.y, p.z))
        xs = [p[0] for p in uvs]
        ys = [p[1] for p in uvs]
        # Eye islands are small. Skip triangles nowhere near the face front.
        if max(p[1] for p in xyz) > -0.06 or min(p[2] for p in xyz) > 1.74 or max(p[2] for p in xyz) < 1.64:
            continue
        x0 = max(int(min(xs)) - 1, 0)
        x1 = min(int(max(xs)) + 2, width)
        y0 = max(int(min(ys)) - 1, 0)
        y1 = min(int(max(ys)) + 2, height)
        (ax, ay), (bx, by), (cx, cy) = uvs
        denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(denom) < 1e-8:
            continue
        for y in range(y0, y1):
            for x in range(x0, x1):
                px, py = x + 0.5, y + 0.5
                w0 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / denom
                w1 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / denom
                w2 = 1.0 - w0 - w1
                if w0 < -0.02 or w1 < -0.02 or w2 < -0.02:
                    continue
                yy = w0 * xyz[0][1] + w1 * xyz[1][1] + w2 * xyz[2][1]
                if hit[y, x] and yy >= pos[y, x, 1]:
                    continue
                pos[y, x] = (
                    w0 * xyz[0][0] + w1 * xyz[1][0] + w2 * xyz[2][0],
                    yy,
                    w0 * xyz[0][2] + w1 * xyz[1][2] + w2 * xyz[2][2],
                )
                hit[y, x] = True
    return pos, hit


def punch_openings(face, cam, mask, peach_screen):
    img = bpy.data.images["Rob0"]
    width, height = img.size
    src = np.array(img.pixels[:], dtype=np.float32).reshape(height, width, 4)
    albedo = src[::-1, :, :3]
    pos, hit = raster_face(face, width, height)
    alum = 0.30 * albedo[..., 0] + 0.55 * albedo[..., 1] + 0.15 * albedo[..., 2]
    awarm = albedo[..., 0] - albedo[..., 1]
    apeach = (awarm > 0.09) & (alum > 0.32)
    aeye = ((alum < 0.46) & (awarm < 0.07)) | ((alum > 0.40) & (awarm < 0.10) & (albedo[..., 2] > 0.28))
    band = hit & (pos[..., 1] < -0.078) & (pos[..., 1] > -0.108) & (pos[..., 2] > 1.672) & (pos[..., 2] < 1.708)
    band &= (np.abs(pos[..., 0]) > 0.008) & (np.abs(pos[..., 0]) < 0.060)
    core = erode(mask, 1)
    rim = dilate(mask, 2) & ~peach_screen
    scene = bpy.context.scene
    punched = np.zeros((height, width), dtype=bool)
    samples = {"Right": [], "Left": []}
    for y, x in zip(*np.where(band)):
        p = Vector((float(pos[y, x, 0]), float(pos[y, x, 1]), float(pos[y, x, 2])))
        co = world_to_camera_view(scene, cam, p)
        sx = int(co.x * RENDER)
        sy = int((1.0 - co.y) * RENDER)
        if not (0 <= sx < RENDER and 0 <= sy < RENDER):
            continue
        inside = core[sy, sx] and not apeach[y, x]
        leftover = rim[sy, sx] and aeye[y, x] and not apeach[y, x]
        if inside or leftover:
            punched[y, x] = True
            if inside:
                samples["Right" if p.x < 0 else "Left"].append((p.x, p.y, p.z))
    punched = dilate(punched, 1) & band & ~apeach
    print("punched", int(punched.sum()), "texels")
    pix = src.copy()
    pix[punched[::-1], 3] = 0.0
    punched_img = bpy.data.images.new("Rob0", width, height, alpha=True)
    punched_img.alpha_mode = "STRAIGHT"
    punched_img.pixels = pix.reshape(-1)
    punched_img.update()
    punched_img.pack()
    mat = face.data.materials[0]
    mat.blend_method = "CLIP"
    mat.alpha_threshold = 0.4
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    tex = next(n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image and n.image.name.startswith("Rob0"))
    tex.image = punched_img
    if not bsdf.inputs["Alpha"].is_linked:
        mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    centers = {}
    for name, rows in samples.items():
        arr = np.array(rows)
        cx = 0.5 * (float(arr[:, 0].min()) + float(arr[:, 0].max()))
        cz = 0.5 * (float(arr[:, 2].min()) + float(arr[:, 2].max()))
        front = float(np.median(arr[:, 1])) - 0.0012
        centers[name] = Vector((cx, front + RADIUS, cz))
        print(name, "center", tuple(round(float(v), 5) for v in centers[name]))
    return centers


def bake_eye(cam, ref, mask, center, name):
    size = 256
    ep = np.zeros((size, size, 4), dtype=np.float32)
    ep[..., 3] = 1
    filled = np.zeros((size, size), dtype=bool)
    scene = bpy.context.scene
    for j in range(size):
        ny = (j + 0.5) / size * 2 - 1
        for i in range(size):
            nx = (i + 0.5) / size * 2 - 1
            if nx * nx + ny * ny >= 0.995:
                continue
            lx = nx * RADIUS
            lz = ny * RADIUS
            ly = -math.sqrt(max(RADIUS * RADIUS - lx * lx - lz * lz, 0.0))
            if ly > -RADIUS * 0.08:
                continue
            world = Vector((center.x + lx, center.y + ly, center.z + lz))
            co = world_to_camera_view(scene, cam, world)
            sx = co.x * RENDER
            sy = (1.0 - co.y) * RENDER
            ix, iy = int(sx), int(sy)
            if not (0 <= ix < RENDER and 0 <= iy < RENDER and mask[iy, ix]):
                continue
            x0 = min(max(int(math.floor(sx)), 0), RENDER - 2)
            y0 = min(max(int(math.floor(sy)), 0), RENDER - 2)
            tx = sx - x0
            ty = sy - y0
            col = (ref[y0, x0] * (1 - tx) + ref[y0, x0 + 1] * tx) * (1 - ty) + (
                ref[y0 + 1, x0] * (1 - tx) + ref[y0 + 1, x0 + 1] * tx
            ) * ty
            ep[j, i, :3] = col
            filled[j, i] = True
    for _ in range(36):
        missing = ~filled
        acc = np.zeros_like(ep)
        cnt = np.zeros((size, size), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            srcf = np.roll(np.roll(filled, dy, 0), dx, 1)
            srcc = np.roll(np.roll(ep, dy, 0), dx, 1)
            take = missing & srcf
            acc[take] += srcc[take]
            cnt[take] += 1
        grow = cnt > 0
        if not grow.any():
            break
        ep[grow] = acc[grow] / cnt[grow, None]
        filled[grow] = True
    ep[~filled, :3] = (0.62, 0.56, 0.52)
    image = bpy.data.images.new("RobEye" + name, size, size, alpha=False)
    image.pixels = ep.reshape(-1)
    image.pack()
    return image


def eye_material(image, name):
    mat = bpy.data.materials.new("RobEye" + name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    # The bake already carries the painted shading.
    bsdf.inputs["Emission Strength"].default_value = 1.0
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    return mat


def add_eyeball(name, center, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=RADIUS, location=center)
    ball = bpy.context.active_object
    ball.name = name
    ball.data.name = name
    ball.data.materials.append(material)
    mesh = ball.data
    uvmap = mesh.uv_layers.active
    for poly in mesh.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            uvmap.data[li].uv = (0.5 + 0.5 * (co.x / RADIUS), 0.5 + 0.5 * (co.z / RADIUS))
    return ball


def parent_to_head(obj, arm):
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = "BONE"
    obj.parent_bone = "Head"
    obj.matrix_world = world


def sphere_front(center, radius, x, z):
    dx = x - center.x
    dz = z - center.z
    span = math.sqrt(max(radius * radius - dx * dx - dz * dz, 1e-8))
    return center.y - span


def cover_ball(center, p, z, clearance):
    front = sphere_front(center, RADIUS + clearance, p.x, z)
    return min(p.y, front)


def rotate_lid(center, p, theta):
    """Swing a lid vertex around the eyeball so the lid keeps its curve."""
    rel_y = p.y - center.y
    rel_z = p.z - center.z
    c, s = math.cos(theta), math.sin(theta)
    y = center.y + rel_y * c - rel_z * s
    z = center.z + rel_y * s + rel_z * c
    return y, z


def lid_poses(face, name, center):
    """Roll the upper lid down over the ball. The punched eye surface stays put."""
    me = face.data
    mw = face.matrix_world
    imw = mw.inverted()
    side = EYE_SIDE[name]
    shut = {}
    half = {}
    moved = 0
    rx = 0.0164
    # Include the lid margin. Corner verts sit just below the painted opening.
    upper_rim = center.z - 0.0006
    fold_top = center.z + 0.0102
    lower_rim = center.z - 0.0058
    lower_floor = center.z - 0.0086
    close_ang = math.atan2(lower_rim + 0.0006 - center.z, RADIUS + 0.0014)
    for v in me.vertices:
        p = mw @ v.co
        if abs(p.x - center.x) > rx * 1.62:
            continue
        # Lids and the fold sit in front of the recessed eye surface.
        if p.y > -0.0912 or p.y < -0.109:
            continue
        if p.z > fold_top or p.z < lower_floor:
            continue
        lateral = (p.x - center.x) / rx
        side_fade = max(0.0, 1.0 - max(0.0, abs(lateral) - 1.05) / 0.45)
        if side_fade < 0.08:
            continue
        outer = max(0.0, lateral * side)
        if p.z >= upper_rim:
            reach = 1.0 if p.z <= center.z + 0.0064 else max(0.0, 1.0 - (p.z - (center.z + 0.0064)) / (fold_top - (center.z + 0.0064)))
            reach = reach * reach * (3.0 - 2.0 * reach) * side_fade
            if reach < 0.06:
                continue
            ang = math.atan2(p.z - center.z, max(0.0035, center.y - p.y))
            # Positive theta drops the upper lid. Outer corners travel a little less.
            theta = max(0.0, ang - (close_ang - 0.04 * outer)) * reach
            y, z = rotate_lid(center, p, theta)
            y = min(y, cover_ball(center, p, z, 0.0010))
            target = Vector((p.x, y, z))
            hy, hz = rotate_lid(center, p, theta * 0.5)
            hy = min(hy, cover_ball(center, p, hz, 0.0007))
            mid = Vector((p.x, hy, hz))
        elif p.z <= lower_rim + 0.0016:
            reach = max(0.0, 1.0 - (lower_rim - p.z) / 0.0034) * side_fade
            if reach < 0.15:
                continue
            # Negative theta raises the lower lid toward the closed line.
            theta = -max(0.0, (center.z - 0.0042) - p.z) / max(RADIUS, 1e-4) * reach * 0.55
            y, z = rotate_lid(center, p, theta)
            y = min(p.y, min(y, cover_ball(center, p, z, 0.0007)))
            target = Vector((p.x, y, z))
            hy, hz = rotate_lid(center, p, theta * 0.45)
            mid = Vector((p.x, min(p.y, hy), hz))
        else:
            continue
        shut[v.index] = imw @ target
        half[v.index] = (imw @ mid) - 0.5 * shut[v.index] + 0.5 * v.co
        moved += 1
    print(name, "lid verts", moved)
    return shut, half


def add_shape_keys(face, centers):
    if face.data.shape_keys is None:
        face.shape_key_add(name="Basis")
    for name, center in centers.items():
        shut, half = lid_poses(face, name, center)
        key = face.shape_key_add(name="eyeBlink" + name)
        for i, co in shut.items():
            key.data[i].co = co
        key.value = 0
        key = face.shape_key_add(name="eyeBlink" + name + "Half")
        for i, co in half.items():
            key.data[i].co = co
        key.value = 0


def export_glb(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_jpeg_quality=84,
        export_skins=True,
        export_morph=True,
        export_morph_normal=False,
        export_animations=False,
        export_yup=True,
        export_apply=False,
    )


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC))
    if "EyeRightPivot" in bpy.data.objects:
        raise SystemExit("source GLB already has rebuilt eyes")
    face = bpy.data.objects["HumanBaseMesh"]
    arm = bpy.data.objects["GeneralSkeleton"]
    cam = setup_camera()
    ref = render_reference(Path("/tmp/rob-eye-reference.png"))
    mask, peach = opening_mask(ref)
    centers = punch_openings(face, cam, mask, peach)

    socket_mat = bpy.data.materials.new("RobSocket")
    socket_mat.use_nodes = True
    sb = socket_mat.node_tree.nodes["Principled BSDF"]
    sb.inputs["Base Color"].default_value = (0.07, 0.04, 0.035, 1)
    sb.inputs["Roughness"].default_value = 0.95

    for name, center in centers.items():
        image = bake_eye(cam, ref, mask, center, name)
        material = eye_material(image, name)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=16, ring_count=8, radius=0.016, location=(center.x, center.y + 0.006, center.z)
        )
        sock = bpy.context.active_object
        sock.name = "Eye" + name + "Socket"
        sock.data.name = sock.name
        sock.scale = (1.15, 0.40, 0.78)
        sock.data.materials.append(socket_mat)
        for poly in sock.data.polygons:
            poly.use_smooth = True
        parent_to_head(sock, arm)
        ball = add_eyeball("Eye" + name, center, material)
        pivot = bpy.data.objects.new("Eye" + name + "Pivot", None)
        bpy.context.scene.collection.objects.link(pivot)
        pivot.location = center
        pivot.empty_display_size = 0.008
        bpy.context.view_layer.update()
        ball.parent = pivot
        ball.matrix_parent_inverse = pivot.matrix_world.inverted()
        parent_to_head(pivot, arm)

    add_shape_keys(face, centers)
    raw = Path("/tmp/rob-eyes.raw.glb")
    export_glb(raw)
    print("wrote", raw, raw.stat().st_size)
    pack = Path(__file__).with_name("pack-rob-eyes.py")
    subprocess.check_call(["python3", str(pack), str(raw), str(DST)])


if __name__ == "__main__":
    main()
