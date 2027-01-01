import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGES, buildShape, decodeBody, fatForKg, kilograms, kgRange } from '../src/body.js';
import { heightText, partName, sideOf } from '../src/names.js';

const body = decodeBody(JSON.parse(readFileSync(new URL('../public/body.json', import.meta.url))));
const man = { sex: 'male', age: 'adult' };

test('every body matches the height and weight on the sliders', () => {
  for (const sex of ['male', 'female']) for (const age in AGES) for (const cm of AGES[age].cm) {
    const [lo, hi] = kgRange(body, sex, age, cm);
    for (const kg of [lo + 1, (lo + hi) / 2, hi - 1]) {
      const p = buildShape(body, sex, age, cm, fatForKg(body, sex, age, cm, kg));
      let top = 0;
      for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]);
      assert.ok(Math.abs(top * 10 - cm) < 0.5, `${sex} ${age} ${cm} cm became ${top * 10}`);
      assert.ok(Math.abs(kilograms(body, p) - kg) < 1, `${sex} ${age} ${kg} kg became ${kilograms(body, p)}`);
    }
  }
});

test('left is the patient\'s left and both sides mirror', () => {
  const count = {};
  for (let f = 0; f < body.region.length; f++) {
    const name = partName(body, man, f), x = body.rest[body.index[f * 3] * 3];
    count[name] = (count[name] ?? 0) + 1;
    if (Math.abs(x) > 0.3 && sideOf(name) !== 'Center') assert.equal(sideOf(name), x > 0 ? 'Left' : 'Right', name);
  }
  for (const n in count) if (n.startsWith('Left')) assert.ok(Math.abs(count[n] - count[n.replace('Left', 'Right')]) <= 2, n);
});

test('known landmarks get the right name', () => {
  const at = (x, y, z) => {
    let best, d = Infinity;
    for (let f = 0; f < body.region.length; f++) {
      const c = [0, 1, 2].map((j) => [0, 1, 2].reduce((s, k) => s + body.rest[body.index[f * 3 + k] * 3 + j] / 3, 0));
      const e = Math.hypot(c[0] - x, c[1] - y, c[2] - z);
      if (e < d) [best, d] = [f, e];
    }
    return partName(body, man, best);
  };
  assert.equal(at(0.7, 1.6, -0.6), 'Left lower back');
  assert.equal(at(-1.9, 5.4, 0.3), 'Right shoulder');
  assert.equal(at(1.8, -4.1, 0.9), 'Left knee');
  assert.equal(at(-2.2, -7.9, -0.6), 'Right heel');
  assert.equal(at(3.0, 3.6, -0.1), 'Left elbow');
  assert.equal(at(-2.2, 4.4, -0.3), 'Right back of upper arm');
  assert.equal(at(0, 7.0, 1.7), 'Nose');
  assert.equal(at(-0.8, 7.1, 0.3), 'Right ear');
});

test('feet and inches carry over', () => assert.equal(heightText(182, 'ft'), '6 ft 0 in'));
