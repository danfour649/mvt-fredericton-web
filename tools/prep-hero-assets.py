"""Bake small street GLBs from the 3D game sources.

Run from the web repo root, with the Godot repo checked out beside it
or pointed at by GTA_ROOT:

    blender -b -noaudio --python-exit-code 1 -P tools/prep-hero-assets.py

Each output keeps a skeleton and a walk or idle clip when the source
has one. Meshes are decimated, textures are capped at 512 px and
written as JPEG, and only the base-colour map is kept. The street
loader is Three's plain GLTFLoader, so the files stay uncompressed
glTF 2.0 with embedded images.
"""
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
GTA = os.environ.get('GTA_ROOT', os.path.abspath(os.path.join(ROOT, '..', 'GTAfredericton')))
OUT = os.path.join(ROOT, 'public', 'street')

# name, source relative to GTA, triangle budget, clips to keep (None = all)
ASSETS = [
    ('peugeot', 'assets/vehicles/pack/peugeot_505.glb', 9000, []),
    ('truck', 'assets/vehicles/coachwork/pickup.glb', 8000, []),
    ('motorcycle', 'assets/vehicles/draft7_motorcycle.glb', 8000, []),
    ('ruby', 'assets/characters/players/ruby.glb', 10000, []),
    ('elder', 'assets/characters/locals/local_elder_woman.glb', 9000, ['walk', 'run']),
    ('goth-woman', 'assets/characters/beach_goths/goth_woman_corset.glb', 9000, ['walk', 'run']),
    ('goth-man', 'assets/characters/beach_goths/goth_man_hat_chains.glb', 9000, ['walk', 'run']),
    ('moose', 'assets/wildlife/moose.glb', 4000, ['Take 001']),
    ('bear', 'assets/wildlife/black_bear_tripo_rigged.glb', 4500, ['idle', 'walk']),
    ('eagle', 'assets/wildlife/bald_eagle_player_tripo.glb', 5000, []),
    # Bird Mode flock gull. Keep Shoulder/Hand/Primaries bones for the wingbeat.
    ('gull', 'assets/wildlife/herring_gull_player.glb', 7000, []),
]


def tri_count():
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    return total


def keep_base_color_only():
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nodes = mat.node_tree.nodes
        links = mat.node_tree.links
        principled = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not principled:
            continue
        base = principled.inputs.get('Base Color')
        keep = None
        if base and base.links:
            src = base.links[0].from_node
            if src.type == 'TEX_IMAGE':
                keep = src.image
        for link in list(links):
            if link.to_node == principled and link.to_socket != base:
                links.remove(link)
        if principled.inputs.get('Metallic'):
            principled.inputs['Metallic'].default_value = 0.0
        if principled.inputs.get('Roughness'):
            principled.inputs['Roughness'].default_value = 0.7
        # Drop unused image nodes so the exporter does not embed them.
        for node in list(nodes):
            if node.type == 'TEX_IMAGE' and node.image != keep:
                nodes.remove(node)


def shrink_images(limit=512):
    for img in bpy.data.images:
        if img.size[0] <= 0 or img.size[1] <= 0:
            continue
        w, h = img.size
        scale = min(1.0, limit / max(w, h))
        if scale < 1.0:
            img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
        img.file_format = 'JPEG'


def decimate_to(budget):
    current = tri_count()
    if current <= budget:
        return current
    ratio = max(0.05, budget / current)
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH' or not obj.data.polygons:
            continue
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        mod = obj.modifiers.new('street_lod', 'DECIMATE')
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except RuntimeError as err:
            print('  decimate skipped', obj.name, err)
            obj.modifiers.remove(mod)
        obj.select_set(False)
    return tri_count()


def drop_extra_actions(keep):
    if keep is None:
        return
    wanted = set(keep)
    for action in list(bpy.data.actions):
        # Blender suffixes duplicate action names; match the stem.
        stem = action.name.split('.')[0]
        if wanted and stem not in wanted and action.name not in wanted:
            bpy.data.actions.remove(action)
    if not wanted:
        for obj in bpy.context.scene.objects:
            if obj.animation_data:
                obj.animation_data_clear()


def join_static_meshes():
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    if len(meshes) < 2:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()


def export_glb(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        export_animations=True,
        export_skins=True,
        export_morph=False,
        export_lights=False,
        export_cameras=False,
        export_extras=False,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_jpeg_quality=72,
        export_unused_images=False,
        export_unused_textures=False,
    )


def normalize_armature_scale():
    """Meshy locals ship a 0.01 armature. Three's clone path leaves that
    scale in place and the walker collapses to a speck, so bake it to 1."""
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'ARMATURE':
            continue
        if max(obj.scale) >= 0.5:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def bake(name, rel, budget, clips):
    src = os.path.join(GTA, rel)
    if not os.path.isfile(src):
        raise SystemExit('missing source ' + src)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    normalize_armature_scale()
    before = tri_count()
    keep_base_color_only()
    shrink_images(512)
    drop_extra_actions(clips)
    after = decimate_to(budget)
    if not any(obj.type == 'ARMATURE' for obj in bpy.context.scene.objects):
        join_static_meshes()
    if name == 'gull':
        needed = {'ShoulderL', 'ShoulderR', 'HandL', 'HandR', 'PrimariesL', 'PrimariesR'}
        found = {bone.name for arm in bpy.context.scene.objects if arm.type == 'ARMATURE' for bone in arm.data.bones}
        missing = needed - found
        if missing:
            raise SystemExit('gull bake lost wing bones: ' + ', '.join(sorted(missing)))
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, name + '.glb')
    export_glb(dest)
    size = os.path.getsize(dest)
    print(f'{name}: {before} -> {after} tris, {size} bytes, {rel}')
    if size > 5 * 1024 * 1024:
        raise SystemExit(name + ' exceeds 5 MB')


def main():
    only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name, rel, budget, clips in ASSETS:
        if only and name not in only:
            continue
        bake(name, rel, budget, clips)


if __name__ == '__main__':
    main()
