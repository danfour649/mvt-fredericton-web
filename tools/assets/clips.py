"""Retarget the PC game's walk and boxing clips onto the baked skeletons.

    python3 tools/assets/clips.py RAW_DIR

Two libraries feed it: Quaternius' Universal Animation Library (CC0) and the
project's own Meshy fight library. Each target gets clips made for its own
skeleton, so nothing is fixed up at run time.

The rule is change-from-rest, not absolute bone directions: a bone's motion
in the source is measured from the source's rest pose and replayed on the
target's. The arms need one more step, because one rig rests in a T and the
others rest in an A, so the target's limb is first swung onto the source's
rest direction.
"""
import json
import os
import struct
import sys

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GTA = os.environ.get('GTA_ROOT', os.path.abspath(os.path.join(ROOT, '..', 'GTAfredericton')))
UAL = os.path.join(GTA, 'assets/characters/hero/AnimationLibrary_Godot_Standard.glb')
FIGHT = os.path.join(GTA, 'assets/characters/fight/fight_library.glb')
FPS = 30

CANON = ['hips', 'spine1', 'spine2', 'spine3', 'neck', 'head']
SIDE = ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']


def names(middle, side):
    out = dict(zip(CANON, middle))
    for s in 'LR':
        out.update({b + s: n for b, n in zip(SIDE, side(s))})
    return out


RIGS = {
    'ual': names(['DEF-hips', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-neck', 'DEF-head'],
                 lambda s: [f'DEF-{b}.{s}' for b in
                            ('shoulder', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe')]),
    'ue': names(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'],
                lambda s: [f'{b}_{s.lower()}' for b in
                           ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball')]),
    'meshy': names(['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head'],
                   lambda s: [{'L': 'Left', 'R': 'Right'}[s] + b for b in
                              ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]),
}
FINGERS = [(f'DEF-{a}.0{i}.{s}', f'{b}_0{i}_{s.lower()}') for s in 'LR' for i in (1, 2, 3)
           for a, b in (('f_index', 'index'), ('f_middle', 'middle'), ('f_pinky', 'pinky'),
                        ('f_ring', 'ring'), ('thumb', 'thumb'))]

# out name: library, clip, start, end (seconds, None = the whole clip)
STREET = {
    'idle': ('ual', 'Idle_Loop', 0, None), 'walk': ('ual', 'Walk_Loop', 0, None),
    'jog': ('ual', 'Jog_Fwd_Loop', 0, None),
}
BOUT = {
    'guard': ('ual', 'Punch_Jab', 0, 0.05), 'high': ('fight', 'jab_l', 0, 0.05),
    'jab': ('ual', 'Punch_Jab', 0, None), 'cross': ('ual', 'Punch_Cross', 0, None),
    'hook': ('fight', 'hook_l', 0, None), 'upper': ('fight', 'uppercut_r', 0, None),
    'kick': ('fight', 'kick_front', 0, None), 'hit': ('ual', 'Hit_Head', 0, None),
    'gut': ('ual', 'Hit_Chest', 0, None), 'reel': ('fight', 'react_body_b', 0, None),
    'roll': ('ual', 'Roll', 0, None), 'down': ('ual', 'Death01', 0, None),
    'duck': ('ual', 'Crouch_Idle_Loop', 0, 0.05), 'win': ('ual', 'Dance_Loop', 0, None),
}


# --- quaternions, xyzw ------------------------------------------------------

def mul(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a, float), -1, 0)
    bx, by, bz, bw = np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def inv(q):
    return np.asarray(q, float) * np.array([-1, -1, -1, 1])


def turn(q, v):
    """Rotate v by q. Either may carry a leading time axis."""
    q, v = np.asarray(q, float), np.asarray(v, float)
    lead = np.broadcast_shapes(q.shape[:-1], v.shape[:-1])
    v4 = np.concatenate([np.broadcast_to(v, (*lead, 3)), np.zeros((*lead, 1))], -1)
    return mul(mul(np.broadcast_to(q, (*lead, 4)), v4), inv(q))[..., :3]


def swing(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    q = np.array([*np.cross(a, b), 1 + a @ b])
    return q / np.linalg.norm(q)


# --- glb --------------------------------------------------------------------

class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        size = struct.unpack('<I', raw[12:16])[0]
        self.path, self.j = path, json.loads(raw[20:20 + size])
        self.bin = bytearray(raw[20 + size + 8:])
        nodes = self.j['nodes']
        self.parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
        self.index = {n.get('name'): i for i, n in enumerate(nodes)}
        self.rot = [np.array(n.get('rotation', [0, 0, 0, 1]), float) for n in nodes]
        self.pos = [np.array(n.get('translation', [0, 0, 0]), float) for n in nodes]
        self.scale = [np.array(n.get('scale', [1, 1, 1]), float) for n in nodes]

    def read(self, i):
        a = self.j['accessors'][i]
        v = self.j['bufferViews'][a['bufferView']]
        kind = {5126: '<f4', 5122: '<i2', 5120: 'i1'}[a['componentType']]
        width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        out = np.frombuffer(self.bin, kind, a['count'] * width, at).reshape(-1, width).astype(float)
        return out / {'<i2': 32767, 'i1': 127}.get(kind, 1) if a.get('normalized') else out

    def chain(self, i):
        out = [i]
        while out[-1] in self.parent:
            out.append(self.parent[out[-1]])
        return out[::-1]

    def world(self, i, rot=None, pos=None):
        """Global rotation and position of a node, per frame when given tracks."""
        rot, pos = rot or {}, pos or {}
        q, p, s = np.array([0, 0, 0, 1.0]), np.zeros(3), np.ones(3)
        for n in self.chain(i):
            p = p + turn(q, s * pos.get(n, self.pos[n]))
            q = mul(q, rot.get(n, self.rot[n]))
            s = s * self.scale[n]
        return q, p

    def sample(self, clip, start, end):
        anim = next(a for a in self.j['animations'] if a['name'] == clip)
        span = max(self.read(s['input'])[-1, 0] for s in anim['samplers'])
        end = min(span, end or span)
        t = np.linspace(start, end, max(2, int(round((end - start) * FPS)) + 1))
        rot, pos = {}, {}
        for c in anim['channels']:
            node, path = c['target'].get('node'), c['target']['path']
            s = anim['samplers'][c['sampler']]
            if path == 'scale' or node is None:
                continue
            k, v = self.read(s['input'])[:, 0], self.read(s['output'])
            if s.get('interpolation') == 'CUBICSPLINE':
                v = v.reshape(len(k), 3, -1)[:, 1]
            if path == 'rotation':
                for i in range(1, len(v)):
                    if v[i] @ v[i - 1] < 0:
                        v[i] = -v[i]
            out = np.stack([np.interp(t, k, v[:, i]) for i in range(v.shape[1])], -1)
            if path == 'rotation':
                rot[node] = out / np.linalg.norm(out, axis=-1, keepdims=True)
            else:
                pos[node] = out
        return t - start, rot, pos

    def add_clip(self, name, t, tracks):
        def put(data, kind, width, comp, norm=False, bounds=False):
            while len(self.bin) % 4:
                self.bin.append(0)
            self.j['bufferViews'].append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': data.nbytes})
            self.bin.extend(data.tobytes())
            acc = {'bufferView': len(self.j['bufferViews']) - 1, 'componentType': comp,
                   'count': len(data), 'type': kind}
            if norm:
                acc['normalized'] = True
            if bounds:
                acc['min'], acc['max'] = [float(data.min())], [float(data.max())]
            self.j['accessors'].append(acc)
            return len(self.j['accessors']) - 1
        time = put(t.astype('<f4'), 'SCALAR', 1, 5126, bounds=True)
        anim = {'name': name, 'channels': [], 'samplers': []}
        for node, path, v in tracks:
            if path == 'rotation':
                out = put(np.round(v * 32767).astype('<i2'), 'VEC4', 4, 5122, True)
            else:
                out = put(v.astype('<f4'), 'VEC3', 3, 5126)
            anim['samplers'].append({'input': time, 'output': out, 'interpolation': 'LINEAR'})
            anim['channels'].append({'sampler': len(anim['samplers']) - 1, 'target': {'node': node, 'path': path}})
        self.j.setdefault('animations', []).append(anim)

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        text = json.dumps(self.j, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(self.bin)))
            f.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


# --- retarget ---------------------------------------------------------------

def retarget(src, src_rig, dst, dst_rig, clip, start, end, fists=None):
    a, b = RIGS[src_rig], RIGS[dst_rig]
    t, rot, pos = src.sample(clip, start, end)
    rest_a = {k: src.world(src.index[n]) for k, n in a.items()}
    rest_b = {k: dst.world(dst.index[n]) for k, n in b.items()}

    def along(rest, k):
        nxt = {'arm': 'fore', 'fore': 'hand', 'thigh': 'shin', 'shin': 'foot'}[k[:-1]] + k[-1]
        return rest[nxt][1] - rest[k][1]

    fix = {}
    for k in a:
        limb = k[:-1]
        if limb in ('arm', 'fore', 'thigh', 'shin'):
            fix[k] = swing(along(rest_b, k), along(rest_a, k))
        elif limb == 'hand':
            fix[k] = swing(along(rest_b, 'fore' + k[-1]), along(rest_a, 'fore' + k[-1]))
        else:
            fix[k] = np.array([0, 0, 0, 1.0])

    goal = {}
    for k, n in a.items():
        now = src.world(src.index[n], rot, pos)[0]
        goal[dst.index[b[k]]] = mul(mul(mul(now, inv(rest_a[k][0])), fix[k]), rest_b[k][0])

    # Walk down the target so each local turn is taken from its posed parent.
    local, world = {}, {}

    def solve(i):
        up = dst.parent.get(i)
        base = np.array([0, 0, 0, 1.0]) if up is None else world[up] if up in world else solve(up)
        if i in goal:
            world[i] = goal[i]
            local[i] = mul(inv(base), goal[i])
        elif fists and i in fists:
            local[i] = np.broadcast_to(fists[i], (len(t), 4))
            world[i] = mul(base, local[i])
        else:
            world[i] = mul(base, dst.rot[i])
        return world[i]

    for i in [*goal, *(fists or {})]:
        solve(i)
    hips_a, hips_b = src.index[a['hips']], dst.index[b['hips']]
    moved = src.world(hips_a, rot, pos)[1] - rest_a['hips'][1]
    moved = np.broadcast_to(moved, (len(t), 3)).copy()
    moved[:, [0, 2]] -= moved[0, [0, 2]]
    moved *= rest_b['hips'][1][1] / rest_a['hips'][1][1]
    up = dst.parent.get(hips_b)
    q, scale = np.array([0, 0, 0, 1.0]), np.ones(3)
    if up is not None:
        q = dst.world(up)[0]
        for n in dst.chain(up):
            scale = scale * dst.scale[n]
    shift = dst.pos[hips_b] + turn(inv(q), moved) / scale
    tracks = [(i, 'rotation', v / np.linalg.norm(v, axis=-1, keepdims=True)) for i, v in local.items()]
    return t, [*tracks, (hips_b, 'translation', shift)], local


def reach(dst, rig, t, tracks):
    """When, and how far forward, a fist or foot gets: where the blow lands."""
    rot = {n: v for n, p, v in tracks if p == 'rotation'}
    pos = {n: v for n, p, v in tracks if p == 'translation'}
    best = (0, 0, '')
    for k in ('handL', 'handR', 'footL', 'footR'):
        z = dst.world(dst.index[RIGS[rig][k]], rot, pos)[1][:, 2]
        if z.max() > best[1]:
            best = (float(t[z.argmax()]), float(z.max()), k)
    return best


def give(path, clips):
    dst = Glb(path)
    rig = 'ue' if 'pelvis' in dst.index else 'meshy'
    fists = None
    if rig == 'ue':
        t, rot, _ = LIB['ual'].sample('Punch_Jab', 0, 0.05)
        src, fists = LIB['ual'], {}
        for a, b in FINGERS:
            ia, ib = src.index[a], dst.index[b]
            # Curl measured in the hand's own space, so either rest pose will do.
            curl = mul(inv(src.rot[ia]), rot[ia][0])
            fists[ib] = mul(dst.rot[ib], curl)
    dst.j['animations'] = []
    for name, (lib, clip, start, end) in clips.items():
        t, tracks, _ = retarget(LIB[lib], {'ual': 'ual', 'fight': 'meshy'}[lib], dst, rig, clip, start, end,
                                fists if clips is BOUT else None)
        dst.add_clip(name, t, tracks)
        if name in ('jab', 'cross', 'hook', 'upper', 'kick'):
            at, far, limb = reach(dst, rig, t, tracks)
            print(f'  {os.path.basename(path)} {name}: lands {at:.2f}s of {t[-1]:.2f}s, {far:.2f} m, {limb}')
    dst.save(path)


LIB = {'ual': Glb(UAL), 'fight': Glb(FIGHT)}


def main():
    raw = sys.argv[1]
    for f in sorted(os.listdir(os.path.join(raw, 'fight'))):  # one per person
        give(os.path.join(raw, 'fight', f), BOUT)
        give(os.path.join(raw, 'street', f), STREET)


if __name__ == '__main__':
    main()
