// The doctor's report, drawn on A4 canvases so any language in the notes renders.
const W = 1240, H = 1754, M = 72;
const FONT = "'Atkinson Hyperlegible Next Variable', Verdana, sans-serif";
const INK = '#10292b', SOFT = '#4a6163', LINE = '#c3d1d1', PAIN = '#c8102e';

function wrap(g, text, width) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    // words, or single characters when a word (or an unspaced script) is wider than the column
    for (const word of para.split(/(?<=\s)/).flatMap((w) => (g.measureText(w).width > width ? [...w] : [w]))) {
      if (line && g.measureText(line + word.trimEnd()).width > width) { lines.push(line.trimEnd()); line = ''; }
      line += word;
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

export function drawReport({ about, rows, note, shots }) {
  const pages = [];
  let g, y;
  const font = (size, weight = 400) => (g.font = `${weight} ${size}px ${FONT}`);
  const write = (text, x, top, color = INK) => { g.fillStyle = color; g.fillText(text, x, top); };
  const page = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'top';
    pages.push(c);
    y = M;
  };
  const rule = () => { g.fillStyle = LINE; g.fillRect(M, y, W - 2 * M, 2); };
  const room = (h) => { if (y + h > H - 110) { page(); return true; } };

  page();
  font(46, 700);
  write('Pain report', M, y);
  font(25);
  const date = new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
  write(date, W - M - g.measureText(date).width, y + 14, SOFT);
  write(about, M, y + 62);
  y += 118;

  const gap = 16, w = (W - 2 * M - 3 * gap) / 4, h = (w * shots[0].image.height) / shots[0].image.width;
  const titles = { front: 'Front', back: 'Back', left: 'Left side', right: 'Right side' };
  ['front', 'back', 'left', 'right'].forEach((view, i) => {
    const { image, pins } = shots.find((s) => s.name === view);
    const x = M + i * (w + gap), k = w / image.width;
    g.drawImage(image, x, y + 38, w, h);
    font(25, 700);
    write(titles[view], x + (w - g.measureText(titles[view]).width) / 2, y);
    if (i < 2) {
      font(20);
      const [a, b] = view === 'front' ? ['R', 'L'] : ['L', 'R'];
      write(a, x + 6, y + 60, SOFT);
      write(b, x + w - 20, y + 60, SOFT);
    }
    font(19, 700);
    const placed = [];
    pins.forEach((p, n) => {
      if (p.hidden) return;
      const px = x + p.x * k, py = y + 38 + p.y * k, out = p.x * k > w / 2 ? 1 : -1;
      let ly = py - 16;
      while (placed.some((q) => q.out === out && Math.abs(q.ly - ly) < 28 && Math.abs(q.px - px) < 70)) ly += 28;
      placed.push({ out, ly, px });
      const lx = Math.min(x + w - 14, Math.max(x + 14, px + out * 34));
      g.strokeStyle = PAIN;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(lx, ly);
      g.stroke();
      g.beginPath();
      g.arc(lx, ly, 14, 0, 7);
      g.fillStyle = '#fff';
      g.fill();
      g.stroke();
      const label = String(n + 1);
      write(label, lx - g.measureText(label).width / 2, ly - 9, PAIN);
    });
  });
  y += h + 62;

  const cols = [[M, '#'], [M + 60, 'Body part'], [M + 460, 'Side'], [M + 590, 'Intensity'], [M + 800, 'Type']];
  const head = () => {
    font(23, 700);
    for (const [x, t] of cols) write(t, x, y, SOFT);
    y += 38;
    rule();
    y += 14;
  };
  head();
  rows.forEach((r, i) => {
    font(25);
    const types = wrap(g, r.types, W - M - cols[4][0]);
    const notes = r.note ? wrap(g, r.note, W - 2 * M - 60) : [];
    if (room(34 * (types.length + notes.length) + 24)) { head(); }
    font(25, 700);
    write(String(i + 1), cols[0][0], y, PAIN);
    write(r.name, cols[1][0], y);
    write(`${r.intensity}/10`, cols[3][0], y);
    font(25);
    write(r.side, cols[2][0], y);
    write(r.level === 'Worst possible' ? 'Worst' : r.level, cols[3][0] + 78, y, SOFT);
    for (const line of types) { write(line, cols[4][0], y); y += 34; }
    for (const line of notes) { write(line, cols[1][0], y, SOFT); y += 34; }
    y += 8;
    rule();
    y += 14;
  });

  if (note) {
    font(25);
    const lines = wrap(g, note, W - 2 * M);
    room(110);
    y += 16;
    font(27, 700);
    write('Note for the doctor', M, y);
    y += 42;
    for (const line of lines) {
      room(34);
      font(25);
      write(line, M, y);
      y += 34;
    }
  }
  pages.forEach((c, i) => {
    g = c.getContext('2d');
    font(20);
    write('Marked by the patient. This is not a diagnosis.', M, H - 70, SOFT);
    const n = `Page ${i + 1} of ${pages.length}`;
    write(n, W - M - g.measureText(n).width, H - 70, SOFT);
  });
  return pages;
}

export function stack(pages) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H * pages.length;
  const g = c.getContext('2d');
  pages.forEach((p, i) => g.drawImage(p, 0, i * H));
  return c;
}

// Smallest valid PDF: one full-page JPEG per A4 page.
export function makePdf(pages) {
  const jpegs = pages.map((c) => Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]), (x) => x.charCodeAt(0)));
  const parts = [], offsets = [];
  let size = 0;
  const put = (x) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; parts.push(b); size += b.length; };
  const object = (n, ...body) => { offsets[n] = size; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n');
  object(1, '<</Type/Catalog/Pages 2 0 R>>');
  object(2, `<</Type/Pages/Count ${jpegs.length}/Kids[${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  jpegs.forEach((jpg, i) => {
    const n = 3 + i * 3, draw = 'q 595 0 0 842 0 0 cm /I Do Q';
    object(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    object(n + 1, `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
    object(n + 2, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  });
  const start = size;
  put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<</Size ${offsets.length}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
