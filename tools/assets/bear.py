"""The black bear, re-skinned so it can stand up and box.

The source is fine from a distance, but its hind-leg bones sit 20 cm in front
of the legs, its weights are as far out as the bones, and the surface is full
of pinholes. Standing it up tears the paws off. So: one closed surface, bones
moved into the legs, weights from the distance to each bone, and the colour
baked across from the original.
"""
import bmesh
import bpy
from mathutils import Vector
from mathutils.geometry import intersect_point_line

BUDGET = 11000
VOXEL_M = 0.013

# Where each leg's joints really are, hip to toe. The mesh is in mid-stride.
LEGS = {
    'leg_hind_{}.L': [(-0.15, -0.50, 0.47), (-0.17, -0.56, 0.25), (-0.22, -0.63, 0.07), (-0.21, -0.47, 0.02)],
    'leg_hind_{}.R': [(0.15, -0.50, 0.47), (0.17, -0.54, 0.25), (0.21, -0.51, 0.07), (0.23, -0.33, 0.02)],
    'leg_front_{}.L': [(-0.14, 0.30, 0.48), (-0.18, 0.21, 0.23), (-0.18, 0.26, 0.07), (-0.20, 0.42, 0.01)],
    'leg_front_{}.R': [(0.14, 0.28, 0.48), (0.16, 0.17, 0.23), (0.17, 0.26, 0.07), (0.17, 0.37, 0.01)],
}
# How thick the body is round each bone: a thick one reaches further.
GIRTH = {'root': 0.25, 'spine': 0.26, 'chest': 0.26, 'neck': 0.19, 'head': 0.17, 'jaw': 0.05, 'ear': 0.045, 'tail': 0.06,
         'upper': 0.13, 'lower': 0.085, 'foot': 0.085}


def set_bones(arm):
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for pattern, joints in LEGS.items():
        for part, a, b in zip(('upper', 'lower', 'foot'), joints, joints[1:]):
            bone = arm.data.edit_bones[pattern.format(part)]
            bone.use_connect = False
            roll = bone.roll
            bone.head, bone.tail = Vector(a), Vector(b)
            bone.roll = roll
    bpy.ops.object.mode_set(mode='OBJECT')


def close(obj):
    """One watertight surface over the same shape."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.remesh_voxel_size = VOXEL_M
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.voxel_remesh()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    # Whatever was sealed inside comes out as loose shells.
    bm.verts.ensure_lookup_table()
    seen, shells = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        shell, stack = [], [v]
        seen.add(v)
        while stack:
            a = stack.pop()
            shell.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        shells.append(shell)
    keep = max(shells, key=len)
    bmesh.ops.delete(bm, geom=[v for s in shells if s is not keep for v in s], context='VERTS')
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.35, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data)
    bm.free()


def girth(name):
    return next(r for key, r in GIRTH.items() if key in name)


def weigh(obj, arm):
    bones = [(b.name, arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local, girth(b.name)) for b in arm.data.bones]
    mesh = obj.data
    rows = []
    for v in mesh.vertices:
        p, row = obj.matrix_world @ v.co, {}
        for name, a, b, r in bones:
            # A left leg never pulls on the right one.
            side = -1 if name.endswith('.L') else 1 if name.endswith('.R') else 0
            if side and p.x * side < 0.015:
                continue
            at, t = intersect_point_line(p, a, b)
            d = (p - (a if t < 0 else b if t > 1 else at)).length
            row[name] = (r / (d + 0.02)) ** 5
        rows.append(row)
    links = [[] for _ in rows]
    for e in mesh.edges:
        links[e.vertices[0]].append(e.vertices[1])
        links[e.vertices[1]].append(e.vertices[0])

    def unit(row):
        s = sum(row.values()) or 1
        return {k: w / s for k, w in row.items()}
    rows = [unit(r) for r in rows]
    for _ in range(4):
        out = []
        for i, row in enumerate(rows):
            mix = {k: w * 2 for k, w in row.items()}
            for j in links[i]:
                for k, w in rows[j].items():
                    mix[k] = mix.get(k, 0) + w * 2 / len(links[i])
            out.append(unit(mix))
        rows = out
    obj.vertex_groups.clear()
    groups = {name: obj.vertex_groups.new(name=name) for name, *_ in bones}
    for i, row in enumerate(rows):
        for k, w in unit(dict(sorted(row.items(), key=lambda kv: -kv[1])[:4])).items():
            if w > 0.01:
                groups[k].add([i], w, 'REPLACE')


def bake_colour(source, obj, size):
    """Carry the fur over to the new surface."""
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    image = bpy.data.images.new('bear', size, size)
    image.generated_color = (0.02, 0.018, 0.016, 1)
    mat = bpy.data.materials.new('body')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = 0.85
    mat.node_tree.nodes.active = node
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    source.select_set(True)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, use_selected_to_active=True,
                        cage_extrusion=0.03, max_ray_distance=0.08, margin=6)
    mat.node_tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    image.pack()


def reskin(source, arm, decimate, smooth, size):
    """Replace `source` with a closed, properly weighted copy."""
    obj = source.copy()
    obj.data = source.data.copy()
    bpy.context.scene.collection.objects.link(obj)
    close(obj)
    decimate(obj, BUDGET)
    smooth(obj, 180)
    for m in list(obj.modifiers):
        if m.type == 'ARMATURE':
            obj.modifiers.remove(m)
    set_bones(arm)
    weigh(obj, arm)
    source.modifiers.clear()
    bake_colour(source, obj, size)
    bpy.data.objects.remove(source, do_unlink=True)
    obj.name = 'bear'
    obj.parent = arm
    obj.modifiers.new('rig', 'ARMATURE').object = arm
    return obj
