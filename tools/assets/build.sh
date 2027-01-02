#!/usr/bin/env bash
# Rebuild public/street and public/fight from the PC game's sources.
#   GTA_ROOT=../GTAfredericton tools/assets/build.sh
# Needs Blender 5, python3 with numpy and Pillow, and npx.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
raw="$(mktemp -d)"
trap 'rm -rf "$raw"' EXIT

blender -b -noaudio --python-exit-code 1 -P "$here/models.py" -- "$raw"
python3 "$here/clips.py" "$raw"
python3 "$here/surfaces.py" "$root/public/street/surfaces.webp"

squeeze() { # in out texture-size
  npx --yes @gltf-transform/cli@4 optimize "$1" "$2" --compress meshopt \
    --texture-compress webp --texture-size "$3" --simplify false --join false \
    --palette false --flatten false --instance false \
    --prune false >/dev/null
}
mkdir -p "$root/public/fight"
for f in "$raw"/street/*.glb; do squeeze "$f" "$root/public/street/$(basename "$f")" 512 & done
wait
for f in "$raw"/fight/*.glb; do squeeze "$f" "$root/public/fight/$(basename "$f")" 1024 & done
wait
du -ch "$root"/public/street/* "$root"/public/fight/* | tail -1
