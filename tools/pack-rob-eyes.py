"""Pack a rebuilt Rob GLB so River Quest can ship it under 2 MB.

The Blender export keeps a PNG albedo with punched eye sockets. This step
rewrites that albedo as WebP, marks the face material as alpha-masked, and
drops the white vertex colours and unused UVs that the round trip added.
"""
from __future__ import annotations

import json
import struct
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/rob-eyes.glb")
DST = Path(sys.argv[2] if len(sys.argv) > 2 else SRC)
ORIG_COLOR_MATS = {"Rob", "Underlay", "Leather", "Canvas", "Visor", "Shades"}
ORIG_UV_MATS = {
    "Rob",
    "Bib",
    "Back",
    "Shell",
    "Gaiter",
    "Leather",
    "Curls",
    "Canvas",
    "Visor",
}


def read_glb(path: Path):
    data = path.read_bytes()
    json_len = struct.unpack_from("<I", data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_len])
    bin_header = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<I4s", data, bin_header)
    if bin_type != b"BIN\x00":
        raise SystemExit("missing BIN chunk")
    blob = data[bin_header + 8 : bin_header + 8 + bin_len]
    return gltf, blob


def image_bytes(gltf, blob, name: str) -> bytes:
    image = next(item for item in gltf["images"] if item.get("name") == name)
    view = gltf["bufferViews"][image["bufferView"]]
    start = view.get("byteOffset", 0)
    return blob[start : start + view["byteLength"]]


def encode_webp(png: bytes) -> bytes:
    image = Image.open(BytesIO(png)).convert("RGBA")
    out = BytesIO()
    image.save(out, "WEBP", quality=86, method=6, alpha_quality=100)
    return out.getvalue()


def encode_jpeg(png: bytes) -> bytes:
    image = Image.open(BytesIO(png)).convert("RGB")
    out = BytesIO()
    image.save(out, "JPEG", quality=86, optimize=True)
    return out.getvalue()


def accessor_views(gltf, acc_index: int) -> list[int]:
    acc = gltf["accessors"][acc_index]
    views = []
    if "bufferView" in acc:
        views.append(acc["bufferView"])
    sparse = acc.get("sparse")
    if sparse:
        views.append(sparse["indices"]["bufferView"])
        views.append(sparse["values"]["bufferView"])
    return views


def pack(gltf, blob):
    replacements = {}
    for image in gltf["images"]:
        name = image.get("name")
        raw = image_bytes(gltf, blob, name)
        if name == "Rob0":
            replacements[image["bufferView"]] = encode_webp(raw)
            image["mimeType"] = "image/webp"
        elif name and name.startswith("RobEye"):
            replacements[image["bufferView"]] = encode_jpeg(raw)
            image["mimeType"] = "image/jpeg"

    rob = next(mat for mat in gltf["materials"] if mat.get("name") == "Rob")
    rob["alphaMode"] = "MASK"
    rob["alphaCutoff"] = 0.4
    # The eyeball bake already carries the painted shading.
    for mat in gltf["materials"]:
        if str(mat.get("name", "")).startswith("RobEye"):
            mat.setdefault("extensions", {})["KHR_materials_unlit"] = {}
            mat["pbrMetallicRoughness"] = {
                "baseColorTexture": mat.get("pbrMetallicRoughness", {}).get("baseColorTexture", {"index": 0}),
                "metallicFactor": 0,
                "roughnessFactor": 1,
            }
    used_unlit = set(gltf.get("extensionsUsed") or [])
    used_unlit.add("KHR_materials_unlit")
    gltf["extensionsUsed"] = sorted(used_unlit)

    rob0 = next(i for i, image in enumerate(gltf["images"]) if image.get("name") == "Rob0")
    for texture in gltf["textures"]:
        if texture.get("source") == rob0:
            texture.setdefault("extensions", {})["EXT_texture_webp"] = {"source": rob0}
            texture.pop("source", None)
    used = set(gltf.get("extensionsUsed") or [])
    required = set(gltf.get("extensionsRequired") or [])
    used.add("EXT_texture_webp")
    required.add("EXT_texture_webp")
    gltf["extensionsUsed"] = sorted(used)
    gltf["extensionsRequired"] = sorted(required)

    face = gltf["meshes"][0]
    for prim in face["primitives"]:
        material = gltf["materials"][prim["material"]]["name"]
        if material not in ORIG_COLOR_MATS:
            prim["attributes"].pop("COLOR_0", None)
        if material not in ORIG_UV_MATS:
            prim["attributes"].pop("TEXCOORD_0", None)
        if material != "Rob":
            prim.pop("targets", None)

    used_acc = set()
    for mesh in gltf["meshes"]:
        for prim in mesh["primitives"]:
            used_acc.update(prim["attributes"].values())
            if "indices" in prim:
                used_acc.add(prim["indices"])
            for target in prim.get("targets") or []:
                used_acc.update(target.values())
    for skin in gltf.get("skins") or []:
        if "inverseBindMatrices" in skin:
            used_acc.add(skin["inverseBindMatrices"])

    used_views = set()
    for acc_index in used_acc:
        used_views.update(accessor_views(gltf, acc_index))
    for image in gltf.get("images") or []:
        used_views.add(image["bufferView"])

    new_blob = bytearray()
    view_map = {}
    new_views = []
    for old_index, view in enumerate(gltf["bufferViews"]):
        if old_index not in used_views:
            continue
        payload = replacements.get(old_index)
        if payload is None:
            start = view.get("byteOffset", 0)
            payload = blob[start : start + view["byteLength"]]
        while len(new_blob) % 4:
            new_blob.append(0)
        new_view = dict(view)
        new_view["byteOffset"] = len(new_blob)
        new_view["byteLength"] = len(payload)
        new_blob.extend(payload)
        view_map[old_index] = len(new_views)
        new_views.append(new_view)

    acc_map = {}
    new_acc = []
    for old_index, acc in enumerate(gltf["accessors"]):
        if old_index not in used_acc:
            continue
        new_item = dict(acc)
        if "bufferView" in new_item:
            new_item["bufferView"] = view_map[new_item["bufferView"]]
        if "sparse" in new_item:
            sparse = dict(new_item["sparse"])
            sparse["indices"] = dict(sparse["indices"])
            sparse["values"] = dict(sparse["values"])
            sparse["indices"]["bufferView"] = view_map[sparse["indices"]["bufferView"]]
            sparse["values"]["bufferView"] = view_map[sparse["values"]["bufferView"]]
            new_item["sparse"] = sparse
        acc_map[old_index] = len(new_acc)
        new_acc.append(new_item)

    for mesh in gltf["meshes"]:
        for prim in mesh["primitives"]:
            prim["attributes"] = {k: acc_map[v] for k, v in prim["attributes"].items()}
            if "indices" in prim:
                prim["indices"] = acc_map[prim["indices"]]
            if prim.get("targets"):
                prim["targets"] = [{k: acc_map[v] for k, v in target.items()} for target in prim["targets"]]
    for skin in gltf.get("skins") or []:
        if "inverseBindMatrices" in skin:
            skin["inverseBindMatrices"] = acc_map[skin["inverseBindMatrices"]]
    for image in gltf.get("images") or []:
        image["bufferView"] = view_map[image["bufferView"]]

    gltf["accessors"] = new_acc
    gltf["bufferViews"] = new_views
    while len(new_blob) % 4:
        new_blob.append(0)
    gltf["buffers"] = [{"byteLength": len(new_blob)}]
    return gltf, bytes(new_blob)


def write_glb(path: Path, gltf, blob: bytes):
    raw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(raw) % 4:
        raw += b" "
    total = 12 + 8 + len(raw) + 8 + len(blob)
    path.write_bytes(
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<I4s", len(raw), b"JSON")
        + raw
        + struct.pack("<I4s", len(blob), b"BIN\x00")
        + blob
    )


def main():
    gltf, blob = read_glb(SRC)
    gltf, blob = pack(gltf, blob)
    write_glb(DST, gltf, blob)
    print("wrote", DST, DST.stat().st_size)


if __name__ == "__main__":
    main()
