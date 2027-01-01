"""Bake MakeHuman's CC0 base mesh and morph targets into public/body.json.

git clone --depth 1 https://github.com/makehumancommunity/makehuman.git
python3 scripts/build-body.py path/to/makehuman/makehuman/data
"""
import base64, json, os, sys
import numpy as np
from regions import NAMES, classify

DATA = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../public/body.json")
UNIT = 0.001  # int16 step in decimetres = 0.1 mm

verts, groups, group = [], {}, None
for line in open(f"{DATA}/3dobjs/base.obj"):
    if line.startswith("v "):
        verts.append([float(x) for x in line.split()[1:4]])
    elif line.startswith("g "):
        group = line[2:].strip()
    elif line.startswith("f "):
        groups.setdefault(group, []).append([int(p.split("/")[0]) - 1 for p in line.split()[1:]])
base = np.array(verts)


def target(name):
    d = np.zeros_like(base)
    for line in open(f"{DATA}/targets/macrodetails/{name}.target"):
        if line.strip() and not line.startswith("#"):
            i, x, y, z = line.split()
            d[int(i)] = float(x), float(y), float(z)
    return d


def tris(name):
    q = np.array(groups[name])
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), len(q)


def b64(a, dtype):
    return base64.b64encode(np.ascontiguousarray(a, dtype=dtype).tobytes()).decode()


parts = {k: tris(g)[0] for k, g in [("body", "body"), ("eyeL", "helper-l-eye"), ("eyeR", "helper-r-eye")]}
used = np.unique(np.concatenate(list(parts.values())))
remap = np.full(len(base), -1)
remap[used] = np.arange(len(used))
pack = lambda v: b64(np.round(v[used] / UNIT), "<i2")

# dominant bone per vertex
best, bone = np.zeros(len(base)), np.array([""] * len(base), dtype=object)
for b, pairs in json.load(open(f"{DATA}/rigs/default_weights.mhw"))["weights"].items():
    for i, w in pairs:
        if w > best[i]:
            best[i], bone[i] = w, b

# Fabric does not follow the skin: smooth the chest on the shapes that always wear a top.
near = [set() for _ in base]
for q in groups["body"]:
    for i in range(4):
        near[q[i]].update((q[i - 1], q[(i + 1) % 4]))
fine = np.array([np.mean([np.linalg.norm(base[i] - base[j]) for j in near[i]]) if near[i] else 9 for i in range(len(base))])
tips = []
for s in "LR":
    chest = [i for i in range(13380) if bone[i] == f"breast.{s}"]
    tips.append(base[sorted(chest, key=lambda i: fine[i])[:12]].mean(0))  # densest cluster of the chest mesh
hips = [i for i in range(13380) if abs(base[i][0]) < 0.6 and -1.3 < base[i][1] < 0.4 and base[i][2] > -0.1 and bone[i].startswith(("spine", "pelvis", "upperleg", "root"))]


def smooth(v, area, steps):
    around = sorted(set().union(*(near[i] for i in area)) | set(area))
    at = {k: n for n, k in enumerate(around)}
    m = np.eye(len(around))
    for i in area:
        m[at[i]] = 0
        m[at[i], [at[k] for k in near[i]]] = 1 / len(near[i])
    v = v.copy()
    v[around] = np.linalg.matrix_power(m, steps) @ v[around]
    return v


def fabric(v, radius, steps=400):
    return smooth(v, [i for i in range(13380) if base[i][2] > 0.6 and min(np.linalg.norm(base[i] - t) for t in tips) < radius], steps)


shapes = {}
for sex in ("male", "female"):
    for age in ("baby", "child", "young", "old"):
        origin = sum(target(f"{r}-{sex}-{age}") for r in ("caucasian", "asian", "african")) / 3
        w = {k: target(f"universal-{sex}-{age}-averagemuscle-{k}weight") for k in ("min", "average", "max")}
        young = age in ("baby", "child")

        def cover(v):
            v = smooth(v, hips, 2)
            return (fabric(v, 0.75) if young else fabric(fabric(v, 0.24), 0.5, 4)) if young or sex == "female" else v

        mid = base + origin + w["average"]
        shapes[f"{sex}-{age}"] = pack(cover(mid))
        if sex == "male" and age == "young":
            v = smooth(mid, hips, 2)
            shapes["male-young-top"] = pack(fabric(v, 0.6) - v)  # only teens wear it
        if age == "baby":
            continue
        for k in ("min", "max"):
            shapes[f"{sex}-{age}-{k}weight"] = pack(cover(w[k] - w["average"]))
            shapes[f"{sex}-{age}-{k}height"] = pack(cover(target(f"height/{sex}-{age}-averagemuscle-averageweight-{k}height")))

region, index, ranges = [], [], {}
for part, t in parts.items():
    ranges[part] = [3 * sum(map(len, index)), 3 * len(t)]
    index.append(remap[t])
    c = base[t].mean(1)
    n = np.cross(base[t[:, 1]] - base[t[:, 0]], base[t[:, 2]] - base[t[:, 0]])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    for tri, ci, ni in zip(t, c, n):
        bs = list(bone[tri])
        region.append(classify(part, max(bs, key=bs.count), ci, ni))

json.dump({
    "source": "MakeHuman base mesh and targets, CC0 1.0",
    "unit": UNIT, "vertices": len(used), "ranges": ranges,
    "index": b64(np.concatenate(index), "<u2"),
    "rest": pack(base), "region": b64(region, "u1"), "names": NAMES, "shapes": shapes,
}, open(OUT, "w"))
print("chest", tips, len(hips))
print(len(used), "vertices,", len(region), "triangles,", os.path.getsize(OUT) // 1024, "KB")
