/* Tab-PDFs, in denen die Tabs nur als Bild stecken (die Tab-Seite im Browser als PDF gedruckt): Bünde, Taktnummern
   und Pausenzahlen selbst aus den Bildpunkten lesen. Liefert dieselben Stücke wie die Schrift einer lesbaren PDF,
   den Rest (Saiten, Takte, Rhythmus) macht analysePage wie bisher. Reiner Rechenteil ohne DOM. */
import { DIGITS } from './ziffern.js';

const GW = 7, GH = 10;   // Raster, in dem eine Ziffer beschrieben wird

/* Ausschnitt um eine Tab-Zeile als eigenes Bitbild, die Notenlinien entfernt (nur wo über und unter der Linie hell ist,
   so bleiben Ziffern ganz, die auf der Linie sitzen). up: so viele Linienabstände darüber */
function region(dark, W, H, g, sp, up = 2.6){
  const x0 = Math.max(0, Math.floor(Math.min(...g.map(l => l.x0)) - sp)), x1 = Math.min(W - 1, Math.ceil(Math.max(...g.map(l => l.x1)) + sp));
  const y0 = Math.max(0, Math.floor(g[0].y - sp * up)), y1 = Math.min(H - 1, Math.ceil(g[g.length - 1].y + sp * 0.75));
  const w = x1 - x0 + 1, h = y1 - y0 + 1, b = new Uint8Array(w * h);
  for(let y = 0; y < h; y++) b.set(dark.subarray((y + y0) * W + x0, (y + y0) * W + x1 + 1), y * w);
  for(const l of g){
    const a = l.ys[0] - y0, z = l.ys[l.ys.length - 1] - y0;
    if(a < 1 || z >= h - 1) continue;
    for(let x = 0; x < w; x++) if(!b[(a - 1) * w + x] && !b[(z + 1) * w + x]) for(let y = a; y <= z; y++) b[y * w + x] = 0;
  }
  return {b, w, h, x0, y0};
}

/* Zusammenhängende dunkle Stellen (8 Nachbarn) */
function parts(R){
  const {b, w, h} = R, lab = new Int32Array(w * h), out = [], st = [];
  for(let i = 0; i < w * h; i++){
    if(!b[i] || lab[i]) continue;
    const c = {id: out.length + 1, minx: 1e9, miny: 1e9, maxx: -1, maxy: -1, n: 0};
    lab[i] = c.id; st.push(i);
    while(st.length){
      const j = st.pop(), x = j % w, y = (j - x) / w; c.n++;
      if(x < c.minx) c.minx = x; if(x > c.maxx) c.maxx = x; if(y < c.miny) c.miny = y; if(y > c.maxy) c.maxy = y;
      for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){
        const xx = x + dx, yy = y + dy; if(xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const k = yy * w + xx; if(b[k] && !lab[k]){ lab[k] = c.id; st.push(k); }
      }
    }
    c.bw = c.maxx - c.minx + 1; c.bh = c.maxy - c.miny + 1;
    out.push(c);
  }
  R.lab = lab; return out;
}

/* Form einer Stelle: Seitenverhältnis und Anteil dunkel je Feld des Rasters (im eigenen Rahmen, also unabhängig von der Größe) */
function shape(R, c){
  const {lab, w} = R, f = new Float64Array(1 + GW * GH);
  f[0] = c.bw / c.bh;
  for(let gy = 0; gy < GH; gy++) for(let gx = 0; gx < GW; gx++){
    const xa = c.minx + gx * c.bw / GW, xb = c.minx + (gx + 1) * c.bw / GW, ya = c.miny + gy * c.bh / GH, yb = c.miny + (gy + 1) * c.bh / GH;
    let s = 0, n = 0;
    for(let y = Math.floor(ya); y < Math.ceil(yb); y++) for(let x = Math.floor(xa); x < Math.ceil(xb); x++){
      const a = (Math.min(x + 1, xb) - Math.max(x, xa)) * (Math.min(y + 1, yb) - Math.max(y, ya)); if(a <= 0) continue;
      if(lab[y * w + x] === c.id) s += a; n += a;
    }
    f[1 + gy * GW + gx] = n ? s / n : 0;
  }
  return f;
}
const dist = (f, t) => { let d = 4 * (f[0] - t[0]) ** 2; for(let i = 1; i < f.length; i++) d += (f[i] - t[i]) ** 2; return d; };
/* sets: Listen von [Zeichen, Form] (dasselbe Zeichen in mehreren Schriften) */
function nearest(f, sets){
  let best = {k: null, d: Infinity};
  for(const set of sets) for(const [k, t] of set){ const d = dist(f, t); if(d < best.d) best = {k, d}; }
  return best;
}

/* Klammer: schmal, und die Mitte liegt links (bei „(“) oder rechts (bei „)“) von oben und unten. Eine 1 ist gerade. */
function paren(R, c){
  if(c.bw / c.bh > 0.45) return null;
  const mean = (ya, yb) => { let s = 0, n = 0; for(let y = ya; y < yb; y++) for(let x = c.minx; x <= c.maxx; x++) if(R.lab[y * R.w + x] === c.id){ s += x; n++; } return n ? s / n : null; };
  const t = c.bh / 4, top = mean(c.miny, Math.round(c.miny + t)), mid = mean(Math.round(c.miny + 1.5 * t), Math.round(c.miny + 2.5 * t)), bot = mean(Math.round(c.maxy - t + 1), c.maxy + 1);
  if(top === null || mid === null || bot === null) return null;
  const off = (mid - (top + bot) / 2) / c.bw;
  return off < -0.25 && Math.abs(top - bot) < c.bw * 0.5 ? '(' : off > 0.25 && Math.abs(top - bot) < c.bw * 0.5 ? ')' : null;
}

const LIMIT = 9;   // weiter weg von jeder Ziffer: kein Bund (Pause, Zeichen, Buchstabe)

/* Stücke {val, x, xl, xr, cy, fs, paren} wie aus der Schrift einer lesbaren PDF, dazu above (über der Zeile: Taktnummer)
   und bold (groß darüber: Zahl einer Mehrtaktpause, aber auch Tempo oder Abschnittsname). groups: Notenlinien je Tab-Zeile. */
export function glyphTokens(dark, W, H, groups, digits = DIGITS){
  const found = [];
  for(const g of groups){
    const sp = (g[g.length - 1].y - g[0].y) / (g.length - 1), R = region(dark, W, H, g, sp);
    for(const c of parts(R)){
      const cy = R.y0 + (c.miny + c.maxy) / 2, h = c.bh / sp;
      if(c.bw > sp * 1.2 || h > 1.4 || h < 0.25) continue;
      const idx = Math.round((cy - g[0].y) / sp);
      const on = idx >= 0 && idx < g.length && Math.abs(cy - g[idx].y) <= sp * 0.42 && h >= 0.55;
      const above = !on && cy < g[0].y - sp * 0.15;
      if(!on && !above) continue;
      // Auf einer Saite ein Bund; darüber klein eine Taktnummer, groß die Zahl einer Mehrtaktpause
      found.push({g, sp, R, c, on, idx, above, set: on ? 'big' : h < 0.8 ? 'small' : 'bold', cy, f: shape(R, c)});
    }
  }
  // Erst mit den mitgelieferten Formen, dann auch mit den Formen dieser Seite: Jede PDF hat ihre eigene Schrift.
  // Buchstaben stehen nur als Gegenprobe drin (Abschnittsnamen über der Zeile), X für gedämpfte Töne. Bei den großen
  // Zahlen über der Zeile nur Ziffern: Fette Buchstaben gleichen ihnen zu sehr; was dort aus Buchstaben wird, sortieren
  // analysePage (nur mitten über einem leeren Takt, höchstens zweistellig) und pdfBars aus.
  const sets = {big: [digits.big], small: [digits.small], bold: [digits.bold.filter(([k]) => /\d/.test(k))]};
  for(const o of found){ o.p = o.on ? paren(o.R, o.c) : null; if(!o.p) o.r = nearest(o.f, sets[o.set]); }
  for(const set of ['big', 'small']){
    const local = {};
    for(const o of found){
      if(o.p || o.set !== set || o.r.d > LIMIT * 0.6 || !/\d/.test(o.r.k)) continue;
      const m = local[o.r.k] = local[o.r.k] || {n: 0, f: new Float64Array(o.f.length)};
      m.n++; o.f.forEach((v, i) => m.f[i] += v);
    }
    const own = []; for(const k in local) if(local[k].n >= 3) own.push([k, local[k].f.map(v => v / local[k].n)]);
    for(const o of found) if(!o.p && o.set === set) o.r = nearest(o.f, [...sets[set], own]);
  }

  // Ziffern nebeneinander zu Zahlen zusammensetzen: je Tab-Zeile in Reihen (Saite oder gleiche Höhe darüber), dann von links
  const rows = new Map();
  for(const o of found){
    if(!o.p && !(o.r.d <= LIMIT && /\d/.test(o.r.k))) continue;
    const q = {ch: o.p || o.r.k, xl: o.R.x0 + o.c.minx, xr: o.R.x0 + o.c.maxx + 1, cy: o.cy, h: o.c.bh};
    let list = rows.get(o.g); if(!list) rows.set(o.g, list = []);
    let row = o.on ? list.find(r => r.idx === o.idx) : list.find(r => r.idx === null && r.set === o.set && Math.abs(r.cy - q.cy) < q.h * 0.3);
    if(!row) list.push(row = {idx: o.on ? o.idx : null, set: o.set, cy: o.on ? o.g[o.idx].y : q.cy, items: []});
    row.items.push(q);
  }
  const tokens = [];
  for(const list of rows.values()) for(const row of list){
    row.items.sort((a, b) => a.xl - b.xl);
    let cur = null;
    const flush = () => {
      const val = cur && cur.val.replace(/[()]/g, '');
      if(val) tokens.push({val, x: (cur.dl + cur.dr) / 2, xl: cur.dl, xr: cur.dr, cy: row.cy, fs: cur.h / 0.72, paren: cur.val.includes('('), above: row.idx === null, bold: row.set === 'bold'});
      cur = null;
    };
    for(const q of row.items){
      const digit = /\d/.test(q.ch);
      // Nur gleich große Ziffern gehören zu einer Zahl: Eine kleine davor ist ein Vorschlag (etwa 5 klein vor 6)
      if(!(cur && q.xl - cur.xr < q.h * 0.45 && (!digit || !cur.h || Math.abs(q.h - cur.h) <= Math.max(q.h, cur.h) * 0.15))){ flush(); cur = {val: '', xr: q.xr, dl: Infinity, dr: -Infinity, h: 0}; }
      cur.val += q.ch; cur.xr = q.xr;
      if(digit){ cur.dl = Math.min(cur.dl, q.xl); cur.dr = q.xr; cur.h = Math.max(cur.h, q.h); }
    }
    flush();
  }
  return tokens;
}

/* Tempo über einer Tab-Zeile (♩ = 120): ein „=“ aus zwei flachen Strichen, rechts davon zwei oder drei Ziffern.
   Sucht bis 6 Linienabstände über der Zeile, nicht über top hinaus. Das Notenzeichen wird nicht gelesen (Viertel ist
   der Normalfall); ein Punkt vor dem „=“ heißt punktierte Viertel. Liefert {bpm, cy, xl, xr} in Vierteln je Minute oder null. */
export function tempoMark(dark, W, H, g, top = 0, digits = DIGITS){
  const sp = (g[g.length - 1].y - g[0].y) / (g.length - 1), up = Math.min(6, (g[0].y - top) / sp);
  if(up < 1) return null;
  const R = region(dark, W, H, g, sp, up);
  const cs = parts(R).map(c => ({c, xl: R.x0 + c.minx, xr: R.x0 + c.maxx + 1, cy: R.y0 + (c.miny + c.maxy) / 2})).filter(o => o.cy < g[0].y - sp * 0.15);
  const flat = cs.filter(o => o.c.bh < sp * 0.25 && o.c.bw >= o.c.bh * 2.5 && o.c.bw < sp * 1.2);
  const dots = cs.filter(o => o.c.bh < sp * 0.3 && o.c.bw < sp * 0.3 && o.c.bw <= o.c.bh * 1.6 && o.c.bh <= o.c.bw * 1.6);
  const set = [...digits.bold, ...digits.small].filter(([k]) => /\d/.test(k));
  for(const a of flat) for(const b of flat){
    if(!(b.cy > a.cy && b.cy - a.cy < sp * 0.5 && Math.abs(b.xl - a.xl) <= sp * 0.15 && Math.abs(b.xr - a.xr) <= sp * 0.15)) continue;
    const eq = {xl: Math.min(a.xl, b.xl), xr: Math.max(a.xr, b.xr), cy: (a.cy + b.cy) / 2};
    // Ziffern rechts vom „=“: gleich hoch, dicht nebeneinander
    let val = '', x = eq.xr, h = 0, xl = 0, cy = 0;
    while(val.length < 3){
      const d = cs.filter(o => o.c.bh >= sp * 0.4 && o.c.bh <= sp * 1.4 && o.c.bw < sp * 1.2 && o.xl >= x - 1 && o.xl - x < (val ? h * 0.45 : sp)
        && Math.abs(o.cy - eq.cy) < o.c.bh * 0.4 && (!h || Math.abs(o.c.bh - h) <= h * 0.15)).sort((p, q) => p.xl - q.xl)[0];
      if(!d) break;
      const r = nearest(shape(R, d.c), [set]);
      if(r.d > LIMIT) break;
      if(!val){ xl = d.xl; cy = d.cy; h = d.c.bh; }
      val += r.k; x = d.xr;
    }
    if(val.length < 2) continue;
    // Punkt neben dem Notenkopf: unten auf Höhe der Ziffern, kurz vor dem „=“ (nicht die Punkte von „let ring“ darunter)
    const dot = dots.some(d => d.xr <= eq.xl + 1 && eq.xl - d.xr < h && d.cy > cy - h * 0.2 && d.cy < cy + h * 0.6);
    return {bpm: Math.round(+val * (dot ? 1.5 : 1)), cy, xl, xr: x};
  }
  return null;
}
