// Body shape: blends MakeHuman's morphs so the mesh really has the chosen height and weight.
export const AGES = {
  child: { label: 'Child', cm: [90, 155], start: { male: 135, female: 135 }, old: 0, young: 0 },
  teen: { label: 'Teen', cm: [130, 200], start: { male: 168, female: 160 }, old: 0, young: 0.6 },
  adult: { label: 'Adult', cm: [140, 210], start: { male: 175, female: 162 }, old: 0, young: 1 },
  elderly: { label: 'Elderly', cm: [135, 200], start: { male: 170, female: 157 }, old: 0.85, young: 0.15 },
};
export const BUILDS = { slim: 0.2, average: 0.5, heavy: 1.35 };
const FAT = [0, 2]; // 0 = MakeHuman minimum weight, 1 = maximum; past 1 adds soft tissue along the skin normals
const DENSITY = 0.985; // kg per litre, whole body

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

export function decodeBody(json) {
  const ints = (s) => Float32Array.from(new Int16Array(bytes(s)), (v) => v * json.unit);
  const shapes = Object.fromEntries(Object.entries(json.shapes).map(([k, v]) => [k, ints(v)]));
  return {
    names: json.names,
    ranges: json.ranges,
    index: new Uint16Array(bytes(json.index)),
    region: new Uint8Array(bytes(json.region)),
    rest: ints(json.rest),
    shapes,
  };
}

// Positions in decimetres, feet at y = 0. `fat` runs 0 to 2, `cm` is the exact standing height.
export function buildShape(body, sex, age, cm, fat) {
  const { young, old } = AGES[age];
  const mix = [];
  const add = (key, k) => k && mix.push([body.shapes[`${sex}-${key}`], k]);
  const [lo, hi] = AGES[age].cm;
  const tall = ((cm - lo) / (hi - lo)) * 2 - 1;
  const baby = age === 'child' ? Math.max(0, Math.min(0.6, (125 - cm) / 58)) : 0;
  add('baby', baby);
  for (const [key, k] of [['child', (1 - young - old) * (1 - baby)], ['young', young], ['old', old]]) {
    if (!(k > 1e-6)) continue;
    add(key, k);
    add(fat < 0.5 ? `${key}-minweight` : `${key}-maxweight`, Math.abs(Math.min(fat, 1) - 0.5) * 2 * k);
    add(tall < 0 ? `${key}-minheight` : `${key}-maxheight`, Math.abs(tall) * 0.6 * k);
  }
  if (sex === 'male' && age === 'teen') add('young-top', young);
  const out = new Float32Array(body.rest.length);
  for (const [a, k] of mix) for (let i = 0; i < out.length; i++) out[i] += a[i] * k;

  if (fat > 1) pad(body, out, fat - 1);

  let min = Infinity, max = -Infinity;
  const { ranges, index } = body;
  for (let i = ranges.body[0]; i < ranges.body[0] + ranges.body[1]; i++) {
    const y = out[index[i] * 3 + 1];
    if (y < min) min = y;
    if (y > max) max = y;
  }
  const s = cm / 10 / (max - min);
  for (let i = 0; i < out.length; i += 3) {
    out[i] *= s;
    out[i + 1] = (out[i + 1] - min) * s;
    out[i + 2] *= s;
  }
  return out;
}

// Thickness (dm) by resting height and distance from the midline: most at the waist, none at head, hands and feet.
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const smooth = (t) => t * t * (3 - 2 * t);
function softness(x, y) {
  const arm = smooth(ramp(x - 0.45 * (5 - y), 1.1, 1.9)) * (y > 0 ? 1 : 0);
  const torso = 0.22 + 0.33 * Math.exp(-(((y - 1.9) / 1.7) ** 2));
  const ends = smooth(ramp(y, -7, -3.5)) * (1 - smooth(ramp(y, 4.6, 6.6)) * 0.9) * (1 - smooth(ramp(y, 6.2, 7.2)));
  const hand = 1 - smooth(ramp(x, 2.6, 4));
  return ends * (torso * (1 - arm) + 0.15 * arm * hand);
}

function pad(body, p, amount) {
  const { index, rest } = body;
  const n = new Float32Array(p.length);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const q of [a, b, c]) for (let j = 0; j < 3; j++) n[q + j] += f[j];
  }
  for (let i = 0; i < p.length; i += 3) {
    const k = (amount * softness(Math.abs(rest[i]), rest[i + 1])) / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1);
    p[i] += n[i] * k;
    p[i + 2] += n[i + 2] * k;
  }
}

export function kilograms(body, p) {
  let v = 0;
  const { ranges, index } = body;
  for (let i = ranges.body[0]; i < ranges.body[0] + ranges.body[1]; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
       - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
       + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return (v / 6) * DENSITY;
}

const kgAt = (body, sex, age, cm, fat) => kilograms(body, buildShape(body, sex, age, cm, fat));

export const kgRange = (body, sex, age, cm) => FAT.map((f) => Math.round(kgAt(body, sex, age, cm, f)));
export const kgForBuild = (body, sex, age, cm, build) => Math.round(kgAt(body, sex, age, cm, BUILDS[build]));

// Find the build whose volume weighs `kg`.
export function fatForKg(body, sex, age, cm, kg) {
  let [lo, hi] = FAT;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (kgAt(body, sex, age, cm, mid) < kg) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
