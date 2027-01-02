"""Bake the web game's street and fight models from the PC game's sources.

Runs inside Blender. Use tools/assets/build.sh, which also retargets the
animation clips (clips.py) and compresses the result.

    blender -b -noaudio --python-exit-code 1 -P tools/assets/models.py -- OUT [name ...]

Every model comes out in metres, facing +Z (glTF), with its feet or wheels
at y = 0. Vertices are welded before they are decimated: a GLB stores split
vertices along UV seams, and decimating those tears the surface open.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bear import reskin  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GTA = os.environ.get('GTA_ROOT', os.path.abspath(os.path.join(ROOT, '..', 'GTAfredericton')))

COACH = 'assets/vehicles/coachwork/'
LOCAL = 'assets/characters/locals/'
GOTH = 'assets/characters/beach_goths/'

# name: source, triangle budget. In-house coachwork except the two noted.
CARS = {
    'car': (COACH + 'car.glb', 4200),
    'hatch': (COACH + 'car_hatch.glb', 4200),
    'wagon': (COACH + 'wagon.glb', 4200),
    'sport': (COACH + 'sports_car.glb', 4200),
    'pickup': (COACH + 'pickup.glb', 4600),
    'van': (COACH + 'mail.glb', 4200),
    'police': (COACH + 'car.glb', 4200),
    'peugeot': ('assets/vehicles/pack/peugeot_505.glb', 5200),
    'motorcycle': ('assets/vehicles/draft7_motorcycle.glb', 4000),
}
PEOPLE = {
    'rob': os.path.join(ROOT, 'public', 'riverquest', 'rob.glb'),
    'ruby': 'assets/characters/players/ruby.glb',
    'elder': LOCAL + 'local_elder_woman.glb',
    'parka': LOCAL + 'local_man_parka.glb',
    'student': LOCAL + 'local_student_man.glb',
    'coat': LOCAL + 'local_woman_coat.glb',
    'goth-woman': GOTH + 'goth_woman_corset.glb',
    'goth-man': GOTH + 'goth_man_hat_chains.glb',
}
# Rob is always on screen and always in the fight, so he gets more of both.
STREET, FIGHT = (3200, 256), (13000, 1024)
ROB_STREET, ROB_FIGHT = (8000, 512), (24000, 1024)
# The cars, the moose and the bear are authored facing -Z. People face +Z.
TURN = Matrix.Rotation(math.pi, 4, 'Z')


def load(rel):
    src = os.path.join(GTA, rel)  # an absolute path stays as it is
    if not os.path.isfile(src):
        raise SystemExit('missing source ' + src)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    # The importer adds an icosphere as a bone shape. It is not the model.
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH' and obj.name.startswith('Icosphere'):
            bpy.data.objects.remove(obj, do_unlink=True)


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def armature():
    return next((o for o in bpy.context.scene.objects if o.type == 'ARMATURE'), None)


def tris(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def select(*objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def join():
    objs = meshes()
    if len(objs) > 1:
        select(*objs)
        bpy.ops.object.join()
    return meshes()[0]


def weld(obj, dist=1e-4):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(obj.data)
    bm.free()
    if obj.data.has_custom_normals:
        select(obj)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()


def decimate(obj, budget):
    count = tris(obj)
    if count <= budget:
        return
    select(obj)
    mod = obj.modifiers.new('lod', 'DECIMATE')
    mod.ratio = budget / count
    mod.use_collapse_triangulate = True
    while obj.modifiers.find(mod.name) > 0:
        bpy.ops.object.modifier_move_up(modifier=mod.name)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def smooth(obj, degrees):
    select(obj)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(degrees))


def principled(mat):
    if not mat or not mat.node_tree:
        return None
    return next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)


def base_color(mat):
    node = principled(mat)
    return tuple(node.inputs['Base Color'].default_value)[:3] if node else (0.5, 0.5, 0.5)


def base_image(mat):
    node = principled(mat)
    links = node.inputs['Base Color'].links if node else []
    todo, seen = [l.from_node for l in links], set()
    while todo:
        n = todo.pop()
        if n in seen:
            continue
        seen.add(n)
        if n.type == 'TEX_IMAGE':
            return n.image
        todo += [l.from_node for s in n.inputs for l in s.links]
    return None


def plain(name, color=(1, 1, 1), rough=0.7, metal=0.0, image=None, vertex=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node, tree = principled(mat), mat.node_tree
    node.inputs['Base Color'].default_value = (*color, 1)
    node.inputs['Roughness'].default_value = rough
    node.inputs['Metallic'].default_value = metal
    if image:
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tree.links.new(tex.outputs['Color'], node.inputs['Base Color'])
    if vertex:
        attr = tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Color'
        tree.links.new(attr.outputs['Color'], node.inputs['Base Color'])
    return mat


def export(path, size, anims=True):
    for img in bpy.data.images:
        big = max(img.size)
        if big > size:
            img.scale(max(1, img.size[0] * size // big), max(1, img.size[1] * size // big))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_animations=anims, export_skins=True,
        export_morph=False, export_extras=False, export_yup=True, export_normals=True,
        export_image_format='JPEG', export_jpeg_quality=92,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_animation_mode='ACTIONS', export_optimize_animation_size=True,
    )
    print(f'BAKED {os.path.basename(path)} {sum(tris(o) for o in meshes())} tris')


# --- cars -------------------------------------------------------------------

def bake_car(name, out):
    """Three materials at most: paint (tinted per car), glass, and the rest,
    which keeps its colours in the vertices."""
    rel, budget = CARS[name]
    load(rel)
    obj = join()
    select(obj)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mats = [s.material for s in obj.material_slots]
    image = next((i for i in map(base_image, mats) if i), None)
    weld(obj)
    decimate(obj, budget)
    me = obj.data
    if image:  # the motorcycle: one painted texture
        me.materials.clear()
        me.materials.append(plain('textured', rough=0.45, metal=0.2, image=image))
        for p in me.polygons:
            p.material_index = 0
    else:
        kinds = []
        for m in mats:
            n = m.name.lower()
            kinds.append(0 if 'paint' in n else 1 if 'glass' in n and 'head' not in n else 2)
        colors = [base_color(m) for m in mats]
        for i, m in enumerate(mats):  # lamps read from above
            n = m.name.lower()
            if n.startswith('lens') or 'headlamp' in n:
                colors[i] = (1.0, 0.96, 0.82)
            elif n.startswith('red'):
                colors[i] = (0.75, 0.02, 0.01)
        if me.color_attributes:
            for a in list(me.color_attributes):
                me.color_attributes.remove(a)
        attr = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
        top = max(v.co.z for v in me.vertices)
        final = []
        for p in me.polygons:
            kind, c = kinds[p.material_index], colors[p.material_index]
            if name == 'police' and kind == 0:
                # Black and white: doors and roof stay white.
                door = abs(p.normal.x) > 0.6 and abs(p.center.y) < 1.05
                if door or (p.center.z > top - 0.16 and p.normal.z > 0.5):
                    kind, c = 2, (0.86, 0.87, 0.88)
            if kind != 2:
                c = (1, 1, 1)
            for li in p.loop_indices:
                attr.data[li].color = (*c, 1)
            final.append(kind)
        me.materials.clear()
        for m in (plain('paint', rough=0.32, metal=0.25, vertex=True),
                  plain('glass', (0.03, 0.05, 0.07), 0.08, 0.6),
                  plain('trim', rough=0.55, metal=0.15, vertex=True)):
            me.materials.append(m)
        me.polygons.foreach_set('material_index', final)
        me.color_attributes.active_color = attr
    lift = min(v.co.z for v in me.vertices)
    me.transform(TURN @ Matrix.Translation((0, 0, -lift)))
    smooth(obj, 34)
    export(os.path.join(out, 'street', name + '.glb'), 512, False)


# --- people and animals -----------------------------------------------------

def unit_armature():
    """Meshy bodies arrive at 0.01 scale. Bake it, or a cloned skeleton
    collapses to a speck."""
    arm = armature()
    if max(arm.scale) < 0.5:
        select(arm)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def one_texture(obj, rough):
    image = next((i for i in (base_image(s.material) for s in obj.material_slots) if i), None)
    obj.data.materials.clear()
    obj.data.materials.append(plain('body', rough=rough, image=image))


def bake_person(name, out):
    street, fight = (ROB_STREET, ROB_FIGHT) if name == 'rob' else (STREET, FIGHT)
    for folder, (budget, size) in (('street', street), ('fight', fight)):
        load(PEOPLE[name])
        unit_armature()
        obj = join()
        if obj.data.shape_keys:  # Rob's face shapes, which neither view needs
            obj.shape_key_clear()
        weld(obj)
        decimate(obj, budget)
        smooth(obj, 70)
        one_texture(obj, 0.78)
        for a in list(bpy.data.actions):  # clips.py gives everyone the same set
            bpy.data.actions.remove(a)
        export(os.path.join(out, folder, name + '.glb'), size)


def bake_bear(out):
    load('assets/wildlife/black_bear_tripo_rigged.glb')
    obj = join()
    weld(obj)
    arm = armature()
    reskin(obj, arm, decimate, smooth, 1024)
    arm.matrix_world = TURN @ arm.matrix_world
    export(os.path.join(out, 'street', 'bear.glb'), 1024)


def bake_bird(name, rel, out):
    load(rel)
    obj = join()
    weld(obj, 1e-5)
    decimate(obj, 2600)
    smooth(obj, 60)
    export(os.path.join(out, 'street', name + '.glb'), 512)


def antler(side):
    """A bull's palm: a cupped plate with points along its outer edge and a
    brow fork at the front. Units are metres from the burr, +x outward."""
    # Outline in the plate's plane: u runs outward, v runs front to back.
    edge = [(0.0, -0.035), (0.16, -0.06), (0.30, -0.15), (0.40, -0.25), (0.53, -0.37),
            (0.50, -0.21), (0.66, -0.26), (0.60, -0.11), (0.76, -0.13), (0.67, 0.00),
            (0.82, 0.03), (0.69, 0.12), (0.80, 0.20), (0.65, 0.22), (0.71, 0.34),
            (0.55, 0.30), (0.56, 0.43), (0.43, 0.33), (0.33, 0.24), (0.20, 0.10), (0.0, 0.035)]
    bm = bmesh.new()
    loop = [bm.verts.new((u, v, 0)) for u, v in edge]
    bm.faces.new(loop)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(2):
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        u, w = v.co.x, v.co.y
        # Rise along the beam, then cup upward at the rim.
        v.co.z = 0.05 * u + 0.42 * max(0, u - 0.18) ** 1.35 + 0.35 * w * w
    res = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.032)
    del res
    brow = [((0.10, -0.03, 0.01), (0.16, -0.22, 0.02), 0.026), ((0.16, -0.20, 0.02), (0.13, -0.40, 0.11), 0.021),
            ((0.16, -0.20, 0.02), (0.28, -0.37, 0.12), 0.019), ((-0.03, 0, 0), (0.18, 0, 0.02), 0.038)]
    for a, b, r in brow:
        a, b = Vector(a), Vector(b)
        rot = (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r, radius2=r * 0.45,
                              depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ rot)
    if side < 0:
        bmesh.ops.scale(bm, vec=(-1, 1, 1), verts=bm.verts)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm


MOOSE_SCALE = 2.78  # puts the withers at two metres


def bake_moose(out):
    """The credited low-poly moose, refined: smoothed, with a dewlap and a
    full set of palmed antlers in place of its two flat slabs."""
    load('assets/wildlife/moose.glb')
    obj, arm = join(), armature()
    for o in list(bpy.context.scene.objects):
        if o not in (obj, arm):
            kids = [k for k in o.children if k in (arm, obj)]
            for k in kids:
                world = k.matrix_world.copy()
                k.parent = None
                k.matrix_world = world
    for o in list(bpy.context.scene.objects):
        if o not in (obj, arm):
            bpy.data.objects.remove(o, do_unlink=True)
    image = base_image(obj.material_slots[0].material)
    world = obj.matrix_world.copy()
    weld(obj)
    me = obj.data
    head = obj.vertex_groups['Head_03'].index
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.verts.layers.deform.verify()
    cut = []
    for v in bm.verts:
        w = world @ v.co
        if v[layer].get(head, 0) > 0.5 and abs(w.x) > 0.052 and w.z > 1.925:
            cut.append(v)
    bmesh.ops.delete(bm, geom=cut, context='VERTS')
    holes = [e for e in bm.edges if e.is_boundary]
    bmesh.ops.holes_fill(bm, edges=holes, sides=0)
    bm.to_mesh(me)
    bm.free()
    print('MOOSE cut', len(cut), 'slab vertices')
    select(obj)
    mod = obj.modifiers.new('smooth', 'SUBSURF')
    mod.levels = 1
    while obj.modifiers.find('smooth') > 0:
        bpy.ops.object.modifier_move_up(modifier='smooth')
    bpy.ops.object.modifier_apply(modifier='smooth')
    smooth(obj, 180)
    me = obj.data
    me.materials.clear()
    me.materials.append(plain('hide', rough=0.9, image=image))
    me.materials.append(plain('antler', (0.36, 0.25, 0.15), 0.6))
    # Antlers and dewlap ride on the head bone.
    inv = world.inverted()
    unit = 1 / MOOSE_SCALE
    for side in (-1, 1):
        part = bpy.data.meshes.new('antler')
        bm = antler(side)
        tilt = Matrix.Rotation(side * math.radians(-17), 4, 'Y') @ Matrix.Rotation(math.radians(-38), 4, 'X')
        # Blender -y is the glTF +z the animal faces, but this rig looks along +y.
        face = Matrix.Scale(-1, 4, (0, 1, 0))
        place = Matrix.Translation((side * 0.036, 0.452, 1.943)) @ tilt @ face @ Matrix.Scale(unit, 4)
        bm.transform(inv @ place)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(part)
        bm.free()
        add_part(obj, arm, part, 'Head_03', 1)
    bell = bpy.data.meshes.new('bell')
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.5)
    bm.transform(inv @ Matrix.Translation((0, 0.478, 1.735)) @ Matrix.Rotation(math.radians(12), 4, 'X')
                 @ Matrix.Diagonal((0.018, 0.034, 0.105, 1)))
    bm.to_mesh(bell)
    bm.free()
    add_part(obj, arm, bell, 'Head_03', 0, uv=(0.5, 0.5))
    # Metres, feet on the ground.
    for o in (obj, arm):
        o.select_set(True)
    low = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
    fit = TURN @ Matrix.Scale(MOOSE_SCALE, 4) @ Matrix.Translation((0, 0, -low))
    arm.matrix_world = fit @ arm.matrix_world
    if obj.parent is None:
        obj.matrix_world = fit @ obj.matrix_world
    for a in bpy.data.actions:
        a.name = 'walk'
    export(os.path.join(out, 'street', 'moose.glb'), 1024)


def add_part(obj, arm, mesh, bone, material, uv=None):
    part = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(part)
    part.matrix_world = obj.matrix_world
    group = part.vertex_groups.new(name=bone)
    group.add(range(len(mesh.vertices)), 1.0, 'REPLACE')
    for s in obj.material_slots:
        mesh.materials.append(s.material)
    layer = mesh.uv_layers.new(name=obj.data.uv_layers[0].name)
    for p in mesh.polygons:
        p.material_index = material
        p.use_smooth = material == 0
    for d in layer.data:
        d.uv = uv or (0.5, 0.5)
    select(obj, part)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.join()


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    out, only = args[0], set(args[1:])
    want = lambda n: not only or n in only
    for n in CARS:
        if want(n):
            bake_car(n, out)
    for n in PEOPLE:
        if want(n):
            bake_person(n, out)
    if want('moose'):
        bake_moose(out)
    if want('bear'):
        bake_bear(out)
    if want('eagle'):
        bake_bird('eagle', 'assets/wildlife/bald_eagle_player_tripo.glb', out)
    if want('gull'):
        bake_bird('gull', 'assets/wildlife/herring_gull_player.glb', out)


main()
