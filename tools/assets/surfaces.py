"""Pack the PC game's ground and wall textures into one strip for the street.

    python3 tools/assets/surfaces.py public/street/surfaces.webp

The sources are Poly Haven (CC0). Each becomes a 256 px square. Layers the
street tints itself (brick, siding, shingle) are stored as neutral detail;
ground layers keep their colour but lose their large-scale blotches, which
are what makes a tiled texture look tiled. The order here is the order of
LAYERS in src/render/three/surfaces.ts.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GTA = os.environ.get('GTA_ROOT', os.path.abspath(os.path.join(ROOT, '..', 'GTAfredericton')))
SIZE, MEAN = 256, 0.72
LAYERS = [('grass', 'ground'), ('asphalt', 'ground'), ('paving', 'ground'), ('concrete', 'ground'),
          ('brick_red', 'tint'), ('siding', 'tint'), ('shingle', 'tint'), ('stone', 'tint')]


def flatten(img):
    """Divide out everything larger than a third of the tile, wrapping."""
    wide = Image.new('RGB', (SIZE * 3, SIZE * 3))
    for x in range(3):
        for y in range(3):
            wide.paste(img, (x * SIZE, y * SIZE))
    low = wide.filter(ImageFilter.GaussianBlur(SIZE / 7)).crop((SIZE, SIZE, SIZE * 2, SIZE * 2))
    a, b = np.asarray(img, float), np.asarray(low, float)
    return a / np.maximum(b, 4)


def main():
    strip = Image.new('RGB', (SIZE, SIZE * len(LAYERS)))
    for i, (name, kind) in enumerate(LAYERS):
        src = Image.open(os.path.join(GTA, 'assets/textures', name, 'albedo.jpg')).convert('RGB')
        img = src.resize((SIZE, SIZE), Image.LANCZOS)
        detail = flatten(img)
        if kind == 'tint':
            detail = np.repeat(detail.mean(axis=2, keepdims=True), 3, axis=2)
        else:  # keep local colour shifts, drop the overall cast
            detail = 0.55 * detail + 0.45 * detail.mean(axis=2, keepdims=True)
        out = np.clip(detail * MEAN * 255, 0, 255).astype('uint8')
        strip.paste(Image.fromarray(out), (0, i * SIZE))
        print(name, 'contrast', round(float(out.std()) / 255, 3))
    strip.save(sys.argv[1], quality=82, method=6)
    print(os.path.getsize(sys.argv[1]), 'bytes')


main()
