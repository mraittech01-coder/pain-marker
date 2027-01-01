import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './style.css';
import { AGES, BUILDS, buildShape, decodeBody, fatForKg, kgForBuild, kgRange } from './body.js';
import { createScene } from './scene.js';
import { heightText, level, partName, sideOf, TYPES, weightText } from './names.js';
import { drawReport, makePdf, stack } from './report.js';

const $ = (id) => document.getElementById(id);
const KEY = 'pain-marker-1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
const who = { sex: 'male', age: 'adult', cm: 175, kg: 70, cmUnit: 'cm', kgUnit: 'kg', ...saved.who };
let points = saved.points ?? [];
let selected = null;
let nextId = Math.max(0, ...points.map((p) => p.id)) + 1;
const past = [];
let body, scene;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ who, points, note: $('note').value })); } catch { /* private mode: keep going without saving */ }
}
const say = (text) => ($('live').textContent = text);
const name = (p) => partName(body, who, p.face);
const fill = (input) => input.style.setProperty('--at', `${((input.value - input.min) / (input.max - input.min)) * 100}%`);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

/* Body settings */
function applyBody() {
  const [lo, hi] = AGES[who.age].cm;
  who.cm = Math.min(hi, Math.max(lo, who.cm));
  const [kgLo, kgHi] = kgRange(body, who.sex, who.age, who.cm);
  who.kg = Math.min(kgHi, Math.max(kgLo, who.kg));
  const covered = who.sex === 'female' || who.age === 'child' || who.age === 'teen';
  scene.setShape(buildShape(body, who.sex, who.age, who.cm, fatForKg(body, who.sex, who.age, who.cm, who.kg)), who.cm, covered);
  Object.assign($('cm'), { min: lo, max: hi, value: who.cm });
  Object.assign($('kg'), { min: kgLo, max: kgHi, value: who.kg });
  $('cmOut').textContent = heightText(who.cm, who.cmUnit);
  $('kgOut').textContent = weightText(who.kg, who.kgUnit);
  $('cm').setAttribute('aria-valuetext', $('cmOut').textContent);
  $('kg').setAttribute('aria-valuetext', $('kgOut').textContent);
  $('cmUnit').textContent = who.cmUnit === 'cm' ? 'Use feet' : 'Use cm';
  $('kgUnit').textContent = who.kgUnit === 'kg' ? 'Use lbs' : 'Use kg';
  fill($('cm'));
  fill($('kg'));
  const builds = Object.keys(BUILDS).map((b) => [b, kgForBuild(body, who.sex, who.age, who.cm, b)]);
  const nearest = builds.reduce((a, b) => (Math.abs(b[1] - who.kg) < Math.abs(a[1] - who.kg) ? b : a))[0];
  for (const [group, value] of [['sex', who.sex], ['age', who.age], ['build', nearest]])
    for (const b of $(group).children) b.setAttribute('aria-pressed', b.value === value);
}
let queued = false;
function bodyChanged() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    applyBody();
    renderPoints();
  });
}
const average = () => (who.kg = kgForBuild(body, who.sex, who.age, who.cm, 'average'));
function choices(group, options, pick) {
  $(group).append(...options.map(([value, label]) => el('button', { type: 'button', value, textContent: label, onclick: () => { pick(value); bodyChanged(); } })));
}
choices('sex', [['male', 'Male'], ['female', 'Female']], (v) => {
  if (v === who.sex) return;
  const untouched = who.cm === AGES[who.age].start[who.sex];
  who.sex = v;
  if (untouched) { who.cm = AGES[who.age].start[v]; average(); }
});
choices('age', Object.entries(AGES).map(([k, a]) => [k, a.label]), (v) => {
  if (v === who.age) return;
  who.age = v;
  who.cm = AGES[v].start[who.sex];
  average();
});
choices('build', [['slim', 'Slim'], ['average', 'Average'], ['heavy', 'Heavy']], (v) => (who.kg = kgForBuild(body, who.sex, who.age, who.cm, v)));
$('cm').oninput = (e) => { who.cm = +e.target.value; bodyChanged(); };
$('kg').oninput = (e) => { who.kg = +e.target.value; bodyChanged(); };
$('cmUnit').onclick = () => { who.cmUnit = who.cmUnit === 'cm' ? 'ft' : 'cm'; bodyChanged(); };
$('kgUnit').onclick = () => { who.kgUnit = who.kgUnit === 'kg' ? 'lbs' : 'kg'; bodyChanged(); };

/* Pain points */
const remember = () => {
  past.push(structuredClone(points));
  if (past.length > 60) past.shift();
};
function undo() {
  if (!past.length) return;
  const notes = new Map(points.map((p) => [p.id, p.note]));
  points = past.pop().map((p) => ({ ...p, note: notes.get(p.id) ?? p.note }));
  if (!points.some((p) => p.id === selected)) selected = points.at(-1)?.id ?? null;
  renderPoints();
  say('Undone');
}
function remove(p) {
  remember();
  points = points.filter((q) => q !== p);
  selected = null;
  renderPoints();
  say(`${name(p)} removed`);
}
function onTap(tap) {
  const near = points
    .map((p) => ({ p, on: scene.touches(p, tap), at: scene.project(p) }))
    .map((n) => ({ ...n, px: Math.hypot(n.at.x - tap.x, n.at.y - tap.y) }))
    .filter(({ on, at, px }) => on || (!at.hidden && px < 11))
    .sort((a, b) => a.px - b.px)[0];
  if (near) return remove(near.p);
  if (points.length >= scene.maxPoints) return say(`You can mark up to ${scene.maxPoints} spots.`);
  remember();
  const p = { id: nextId++, face: tap.face, bary: tap.bary, intensity: 5, types: [], note: '' };
  points.push(p);
  select(p.id);
  $('app').dataset.tab = 'pain';
  showTab();
  say(`${name(p)} marked`);
}
function select(id) {
  selected = id;
  renderPoints();
  $('list').querySelector('[aria-expanded="true"]')?.parentElement.scrollIntoView({ block: innerWidth <= 760 ? 'start' : 'nearest' });
}
const summary = (p) => [level(p.intensity), ...p.types].join(', ');

// The mouth turns down and the brows tighten as the number rises.
function face(n) {
  const k = (n - 1) / 9, mouth = 4 - k * 9;
  return `<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/><path d="M10 ${25 - mouth / 3}Q18 ${25 + mouth} 26 ${25 - mouth / 3}M9 ${10 + k * 2}l6 ${-k * 3}M27 ${10 + k * 2}l-6 ${-k * 3}M12.5 16v1.5M23.5 16v1.5"/></svg>`;
}
function editor(p, row) {
  const slider = el('input', { type: 'range', min: 1, max: 10, step: 1, value: p.intensity, id: `level${p.id}` });
  const label = el('label', { htmlFor: slider.id });
  const box = el('div', { className: 'level', innerHTML: face(p.intensity) }, label, slider);
  let dragging = false;
  const show = () => {
    label.textContent = `Pain ${p.intensity} of 10: ${level(p.intensity).toLowerCase()}`;
    slider.setAttribute('aria-valuetext', `${p.intensity} of 10, ${level(p.intensity)}`);
    box.firstChild.outerHTML = face(p.intensity);
    row.querySelector('strong').textContent = p.intensity;
    row.querySelector('span span').textContent = summary(p);
    fill(slider);
  };
  show();
  slider.oninput = () => {
    if (!dragging) remember();
    dragging = true;
    p.intensity = +slider.value;
    show();
    scene.setPoints(points, selected);
    $('undo').disabled = false;
    save();
  };
  slider.onchange = () => (dragging = false);
  const types = el('div', { className: 'types', role: 'group', ariaLabel: 'Type of pain' }, ...TYPES.map((t) => {
    const b = el('button', { type: 'button', textContent: t, ariaPressed: String(p.types.includes(t)) });
    b.onclick = () => {
      remember();
      p.types = p.types.includes(t) ? p.types.filter((x) => x !== t) : TYPES.filter((x) => x === t || p.types.includes(x));
      b.ariaPressed = String(p.types.includes(t));
      show();
      $('undo').disabled = false;
      save();
    };
    return b;
  }));
  const text = el('textarea', { rows: 2, maxLength: 400, value: p.note, placeholder: 'Only hurts when I turn my head' });
  text.oninput = () => { p.note = text.value; save(); };
  return el('div', { className: 'edit' }, box, types,
    el('label', { className: 'note' }, 'About this spot', text),
    el('button', { type: 'button', textContent: 'Remove this spot', onclick: () => remove(p) }));
}
function renderPoints() {
  scene.setPoints(points, selected);
  $('list').replaceChildren(...points.map((p, i) => {
    const open = p.id === selected;
    const row = el('button', { type: 'button', className: 'row', ariaExpanded: String(open) },
      el('b', { textContent: i + 1 }), el('span', {}, name(p), el('span', { textContent: summary(p) })), el('strong', { textContent: p.intensity }));
    row.onclick = () => {
      select(open ? null : p.id);
      if (!open) scene.lookAt(p);
      $('list').children[i].firstChild.focus({ preventScroll: true });
    };
    return el('li', {}, row, ...(open ? [editor(p, row)] : []));
  }));
  $('pins').replaceChildren(...points.map((p, i) => el('button', {
    type: 'button', textContent: i + 1, ariaLabel: `${i + 1}, ${name(p)}`, ariaPressed: String(p.id === selected), onclick: () => { $('app').dataset.tab = 'pain'; showTab(); select(p.id); },
  })));
  $('count').textContent = points.length ? `${points.length} pain point${points.length > 1 ? 's' : ''}` : 'Pain points';
  $('empty').hidden = points.length > 0;
  $('undo').disabled = !past.length;
  $('clear').disabled = $('open').disabled = !points.length;
  save();
  onFrame();
}
function onFrame() {
  if (!scene) return;
  points.forEach((p, i) => {
    const pin = $('pins').children[i];
    if (!pin) return;
    const at = scene.project(p);
    pin.hidden = at.hidden;
    pin.style.transform = `translate(${at.x}px, ${at.y}px)`;
  });
  $('app').classList.toggle('close', scene.zoomedIn());
  const f = scene.facing();
  $('edgeA').textContent = f > 0.5 ? 'Right side' : f < -0.5 ? 'Left side' : '';
  $('edgeB').textContent = f > 0.5 ? 'Left side' : f < -0.5 ? 'Right side' : '';
}
$('undo').onclick = undo;
$('clear').onclick = () => { remember(); points = []; selected = null; renderPoints(); say('All spots cleared. Undo brings them back.'); };
$('note').value = saved.note ?? '';
$('note').oninput = save;

/* Stage buttons and tabs */
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => scene?.view(b.dataset.view);
for (const b of document.querySelectorAll('[data-zoom]')) b.onclick = () => scene?.zoom(+b.dataset.zoom);
for (const b of document.querySelectorAll('[data-pan]')) b.onclick = () => scene?.pan(+b.dataset.pan);
function showTab() {
  for (const b of document.querySelectorAll('.tabs button')) b.ariaPressed = String(b.dataset.tab === $('app').dataset.tab);
}
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { $('app').dataset.tab = b.dataset.tab; showTab(); };

/* Report */
const claude = window.claude?.use?.('downloads').catch(() => null); // only present when hosted as a Claude artifact
let pages = [];
const file = (blob, ext) => new File([blob], `pain-report-${new Date().toLocaleDateString('en-CA')}.${ext}`, { type: blob.type });
const image = async () => file(await new Promise((done) => stack(pages).toBlob(done, 'image/png')), 'png');
const pdf = () => file(makePdf(pages), 'pdf');
$('open').onclick = () => {
  const rows = points.map((p) => ({ name: name(p), side: sideOf(name(p)), intensity: p.intensity, level: level(p.intensity), types: p.types.join(', ') || 'Not given', note: p.note.trim() }));
  const about = `${who.sex === 'male' ? 'Male' : 'Female'}, ${AGES[who.age].label.toLowerCase()}, ${heightText(who.cm, who.cmUnit)}, ${weightText(who.kg, who.kgUnit)}`;
  pages = drawReport({ about, rows, note: $('note').value.trim(), shots: scene.snapshots(points, 560, 1040) });
  const alt = rows.map((r, i) => `${i + 1}. ${r.name}, ${r.intensity} of 10, ${r.types}. ${r.note}`).join(' ');
  pages.forEach((c, i) => { c.role = 'img'; c.ariaLabel = i ? `Report page ${i + 1}` : `Pain report. ${about}. ${alt} ${$('note').value}`; });
  $('pages').replaceChildren(...pages);
  $('saved').textContent = '';
  $('share').hidden = !navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  $('report').showModal();
};
$('close').onclick = () => $('report').close();
async function download(f) {
  try {
    if (claude) {
      const d = await claude;
      if (!d) throw new Error('unavailable');
      await d.save({ filename: f.name, data: f });
    } else {
      const a = el('a', { href: URL.createObjectURL(f), download: f.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
    $('saved').textContent = `Saved ${f.name}`;
  } catch {
    $('saved').textContent = 'The file was not saved. Try again, or take a screenshot of this page.';
  }
}
$('png').onclick = async () => download(await image());
$('pdf').onclick = () => download(pdf());
$('share').onclick = async () => {
  try { await navigator.share({ files: [pdf()], title: 'Pain report' }); } catch (e) {
    if (e.name !== 'AbortError') $('saved').textContent = 'Sharing did not work. Save the PDF and send that instead.';
  }
};

try {
  const r = await fetch('./body.json');
  if (!r.ok) throw new Error(r.status);
  body = decodeBody(await r.json());
  if (!saved.who) average();
  scene = createScene($('body'), body, { onTap, onFrame });
  applyBody();
  renderPoints();
  $('hint').textContent = 'Tap the spot. Tap it again to remove it.';
} catch (e) {
  console.error(e);
  $('hint').textContent = 'The 3D body did not load. Check your connection, then reload. This page needs a browser with WebGL.';
}
