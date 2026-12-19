/* Notenbild zeichnen (VexFlow), Takt hervorheben, Takt-Menü (anhören, Schleife, Rhythmus) */
import { EPS, VFKEY, spell, vfKey, splitDur, tupletMarks, pedalMarks, altText, BAR_RHYTHMS, setBarRhythm, tripOK } from '../kern/index.js';
import { $, escH, reduced, on, emit } from './basis.js';
import { app, songTitle, render } from './zustand.js';
import { save } from './speicher.js';
import { playFrom, loopBars } from './klang.js';

const VF = window.Vex && window.Vex.Flow;
export let layout = [];          // je Takt: {div, l, w, t, h} in Prozent der Zeile
let hlEl = null, menuGi = -1, menuFocus = null, dirty = true;

function makeNotes(dur, keys, clef, rest, on){
  return splitDur(dur, on).map(([v, code, dots, trip]) => {
    const k = rest ? [code === 'w' ? (clef === 'treble' ? 'd/5' : 'f/3') : (clef === 'treble' ? 'b/4' : 'd/3')] : keys;
    const n = new VF.StaveNote({clef, keys: k, duration: code + (rest ? 'r' : ''), dots, auto_stem: !rest});
    if(dots){ try { VF.Dot.buildAndAttach([n], {all: true}); } catch (e) { for(let i = 0; i < keys.length; i++) n.addModifier(new VF.Dot(), i); } }
    n._u = Math.round(v * 24); n._trip = !!trip;
    return n;
  });
}
function subtitle(o){
  const act = app.tracks.filter(t => t.active && t.role !== 'none'), from = [];   // „Nur Text“ spielt nicht mit
  if(act.some(t => t.kind === 'text' || t.kind === 'pdf')) from.push('Gitarren-Tabulatur');
  if(act.some(t => t.kind === 'gp')) from.push('Guitar Pro');
  if(act.some(t => t.kind === 'chords')) from.push('Akkorden');
  const onlyChords = act.length && act.every(t => t.kind === 'chords');
  return (onlyChords ? 'Klavierbegleitung aus Akkorden' : 'Klavier · aus ' + from.join(' und ')) +
    (o.transpose ? ` · um ${o.transpose > 0 ? '+' : '−'}${Math.abs(o.transpose)} Halbtöne transponiert` : '');
}
export function drawScore(forPrint){
  const box = $('score'); box.innerHTML = ''; layout = []; hlEl = null; dirty = false;
  const reopen = menuGi; menuGi = -1;
  const S = app.lastScore;
  if(!S || !VF){ box.innerHTML = `<p class="ph">${!VF ? 'Das Notenbild konnte nicht geladen werden. Bitte die Seite neu laden.' : app.tracks.length ? app.summary || 'Noch keine Töne erkannt.' : 'Hier erscheinen die Klaviernoten.'}</p>`; updateBarHint(); emit('drawn'); return; }
  const {bars, fifths, o} = S;
  const PM = bars.some(b => b.pedal && b.pedal.length) ? pedalMarks(bars) : null;
  const title = songTitle();
  if(title){ const h = document.createElement('h2'); h.textContent = title; box.appendChild(h); }
  const sub = document.createElement('div'); sub.className = 'sub'; sub.textContent = subtitle(o); box.appendChild(sub);
  const W = forPrint ? 1000 : Math.max(300, Math.floor(box.clientWidth || 800));
  let per = o.perLine === 'auto' ? Math.floor((W - 60) / 185) : +o.perLine;
  per = Math.max(1, Math.min(per, 6, Math.floor((W - 60) / 140)));
  if(forPrint) per = Math.min(per, 4);
  const keySpec = VFKEY[fifths], nAcc = Math.abs(fifths);
  const prev = {treble: null, bass: null}; let mid = 0;
  const TY = 90, BY = 200, C = VF.StaveConnector.type;
  for(let s = 0; s * per < bars.length; s++){
    const div = document.createElement('div'); div.className = 'sys'; box.appendChild(div);
    const renderer = new VF.Renderer(div, VF.Renderer.Backends.SVG); renderer.resize(W, 400);
    const ctx = renderer.getContext();
    const base = s * per, chunk = bars.slice(base, base + per);
    const tsShow = chunk.map((b, i) => { const p = bars[base + i - 1]; return !p || p.ts.num !== b.ts.num || p.ts.den !== b.ts.den; });
    const extra = 42 + nAcc * 10 + (tsShow[0] ? 26 : 0);
    const tsX = tsShow.map((v, i) => i > 0 && v ? 26 : 0);
    const mw = (W - 8 - extra - tsX.reduce((a, b) => a + b, 0)) / per;
    let x = 4, tTop = 0, bBot = 0; const marks = [];
    const ped = {list: [], low: 0}, lyr = [];
    chunk.forEach((bar, i) => {
      const gi = base + i, w = mw + (i === 0 ? extra : 0) + tsX[i], isLast = gi === bars.length - 1;
      const ts = new VF.Stave(x, TY, w), bs = new VF.Stave(x, BY, w);
      if(i === 0){ ts.addClef('treble').addKeySignature(keySpec); bs.addClef('bass').addKeySignature(keySpec); }
      if(tsShow[i]){ const sig = bar.ts.num + '/' + bar.ts.den; ts.addTimeSignature(sig); bs.addTimeSignature(sig); }
      if(gi > 0) ts.setMeasure(gi + 1);
      if(bar.repStart){ ts.setBegBarType(VF.Barline.type.REPEAT_BEGIN); bs.setBegBarType(VF.Barline.type.REPEAT_BEGIN); }
      if(bar.repEnd){ ts.setEndBarType(VF.Barline.type.REPEAT_END); bs.setEndBarType(VF.Barline.type.REPEAT_END); }
      else if(isLast){ ts.setEndBarType(VF.Barline.type.END); bs.setEndBarType(VF.Barline.type.END); }
      if(bar.alt){
        const pa = i > 0 && bars[gi - 1].alt === bar.alt, na = i < chunk.length - 1 && bars[gi + 1] && bars[gi + 1].alt === bar.alt, T = VF.Volta.type;
        ts.setVoltaType(!pa && !na ? T.BEGIN_END : !pa ? T.BEGIN : !na ? T.END : T.MID, altText(bar.alt), -6);
      }
      const start = Math.max(ts.getNoteStartX(), bs.getNoteStartX()); ts.setNoteStartX(start); bs.setNoteStartX(start);
      ts.setContext(ctx).draw(); bs.setContext(ctx).draw();
      tTop = ts.getYForLine(0); bBot = bs.getYForLine(4);
      if(i === 0){ new VF.StaveConnector(ts, bs).setType(C.BRACE).setContext(ctx).draw(); new VF.StaveConnector(ts, bs).setType(C.SINGLE_LEFT).setContext(ctx).draw(); }
      else if(bar.repStart) new VF.StaveConnector(ts, bs).setType(C.BOLD_DOUBLE_LEFT).setContext(ctx).draw();
      new VF.StaveConnector(ts, bs).setType(isLast || bar.repEnd ? C.BOLD_DOUBLE_RIGHT : C.SINGLE_RIGHT).setContext(ctx).draw();

      const tn = [], bn = [], ties = [], xties = []; mid++;
      [['treble', tn, 'rh'], ['bass', bn, 'lh']].forEach(([clef, arr, h]) => {
        bar.hands[h].forEach(ev => {
          const rest = !ev.midi.length;
          const keys = rest ? [clef === 'treble' ? 'b/4' : 'd/3'] : ev.midi.map(m => vfKey(spell(m, fifths)));
          const ns = makeNotes(ev.dur, keys, clef, rest, ev.on);
          ev._vf = ns[0];
          if(!rest && ns.length > 1) for(let k = 0; k < ns.length - 1; k++) ties.push([ns[k], ns[k + 1], ev.midi.length]);
          const pv = prev[clef];
          if(!rest && ev.tied.length && pv){
            const fi = [], li = [];
            ev.tied.forEach(m => { const a = pv.midi.indexOf(m), b = ev.midi.indexOf(m); if(a >= 0 && b >= 0){ fi.push(a); li.push(b); } });
            if(fi.length) xties.push({from: pv.note, to: ns[0], fi, li, same: pv.mid === mid});
          }
          prev[clef] = rest ? null : {note: ns[ns.length - 1], midi: ev.midi, mid};
          arr.push(...ns);
        });
      });
      // Triolen vor dem Formatieren anlegen, sie ändern die Notenlängen
      const tuplets = [];
      [tn, bn].forEach(arr => {
        const tm = tupletMarks(arr.map(n => ({trip: n._trip, u: n._u}))); let g = null;
        arr.forEach((n, i) => {
          if(tm[i] & 1) g = [];
          if(g) g.push(n);
          if(tm[i] & 2 && g){ const beamable = g.every(x => !x.isRest() && x._u < 16); tuplets.push(new VF.Tuplet(g, {num_notes: 3, notes_occupied: 2, bracketed: !beamable})); g = null; }
        });
      });
      const mk = ns => { const v = new VF.Voice({num_beats: bar.ts.num, beat_value: bar.ts.den}).setMode(VF.Voice.Mode.SOFT); v.addTickables(ns); return v; };
      const tv = mk(tn), bv = mk(bn);
      try { VF.Accidental.applyAccidentals([tv], keySpec); VF.Accidental.applyAccidentals([bv], keySpec); } catch (e) {}
      const bopt = bar.ts.den === 8 && bar.ts.num % 3 === 0 ? {groups: [new VF.Fraction(3, 8)]} : {};
      const beams = [...VF.Beam.generateBeams(tn, bopt), ...VF.Beam.generateBeams(bn, bopt)];
      const beamed = new Set(beams.flatMap(b => b.getNotes()));
      [...tn, ...bn].forEach(n => { if(!beamed.has(n) && !n.isRest() && typeof n.autoStem === 'function') n.autoStem(); });
      new VF.Formatter().joinVoices([tv]).joinVoices([bv]).format([tv, bv], Math.max(40, ts.getNoteEndX() - start - 12));
      tv.draw(ctx, ts); bv.draw(ctx, bs);
      if(PM && PM[gi].length) pedalAnchors(PM[gi], bar, bs, bn, x + w, ped);
      if(o.lyrics !== false && bar.lyrics) lyricAnchors(bar, bs, x + w, lyr);
      beams.forEach(b => b.setContext(ctx).draw());
      tuplets.forEach(t => t.setContext(ctx).draw());
      ties.forEach(([a, b, n]) => { const idx = [...Array(n).keys()]; new VF.StaveTie({first_note: a, last_note: b, first_indices: idx, last_indices: idx}).setContext(ctx).draw(); });
      xties.forEach(t => {
        try {
          if(t.same || i > 0) new VF.StaveTie({first_note: t.from, last_note: t.to, first_indices: t.fi, last_indices: t.li}).setContext(ctx).draw();
          else {
            new VF.StaveTie({first_note: t.from, last_note: null, first_indices: t.fi, last_indices: t.fi}).setContext(t.from.getContext()).draw();
            new VF.StaveTie({first_note: null, last_note: t.to, first_indices: t.li, last_indices: t.li}).setContext(ctx).draw();
          }
        } catch (e) {}
      });
      let top = ts.getYForLine(0) - 10;
      tn.forEach(n => { try { const bb = n.getBoundingBox(); if(bb) top = Math.min(top, bb.getY() - 8); } catch (e) {} });
      if(bar.alt) top = Math.min(top, ts.getYForLine(0) - 34);
      ctx.save(); ctx.setFillStyle('#111');
      if(o.chords && bar.chords.length){
        ctx.setFont('Arial', 14, 'bold');
        bar.chords.forEach(c => {
          const ev = bar.hands.rh.find(e => e.on <= c.on + EPS && c.on < e.on + e.dur - EPS) || bar.hands.lh.find(e => e.on <= c.on + EPS && c.on < e.on + e.dur - EPS);
          ctx.fillText(c.text, ev && ev._vf ? ev._vf.getAbsoluteX() - 2 : x + 14, top);
        });
        top -= 20;
      }
      if(o.sections && bar.label){ ctx.setFont('Arial', 15, 'bold'); ctx.fillText(bar.label, x + (i === 0 ? 2 : 8), top - 2); }
      if(bar.repEnd && bar.times > 2){ ctx.setFont('Arial', 13, 'normal', 'italic'); ctx.fillText(bar.times + '×', x + w - 30, ts.getYForLine(0) - 8); }
      ctx.restore();
      marks.push({gi, x, w});
      x += w;
    });
    if(ped.list.length) drawPedal(ctx, ped, x);
    const svg = div.querySelector('svg');
    if(lyr.length) drawLyrics(ctx, svg, lyr, bBot + 22 + (ped.list.length ? 34 + Math.max(0, ped.low) : 0));
    let y0 = 0, h = 400;
    try { const bb = svg.getBBox(); y0 = Math.floor(bb.y - 8); h = Math.ceil(bb.height + 16); } catch (e) {}
    svg.setAttribute('viewBox', `0 ${y0} ${W} ${h}`); svg.setAttribute('width', W); svg.setAttribute('height', h);
    svg.style.width = ''; svg.style.height = '';
    const t0 = tTop - 14, t1 = bBot + 14;
    marks.forEach(m => { layout[m.gi] = {div, l: m.x / W * 100, w: m.w / W * 100, t: (t0 - y0) / h * 100, h: (t1 - t0) / h * 100}; });
  }
  if(!forPrint) syncBarUI(reopen);
  emit('drawn');
}
/* Pedalzeichen unter dem Bass-System (Klavier-Modus): „Ped.“, durchgezogene Linie, Kerbe beim Wechsel.
   Gesammelt wird je Zeile, damit die Linie über die Taktstriche läuft. */
function pedalAnchors(marks, bar, bs, bn, endX, ped){
  const B = bar.ts.num * 4 / bar.ts.den;
  bn.forEach(n => { try { const bb = n.getBoundingBox(); if(bb) ped.low = Math.max(ped.low, bb.getY() + bb.getH() - bs.getYForLine(4)); } catch (e) {} });
  marks.forEach(m => {
    let px = null;
    for(const h of ['lh', 'rh']){ const e = bar.hands[h].find(e => Math.abs(e.on - m.t) < EPS && e._vf); if(e){ px = e._vf.getAbsoluteX(); break; } }
    if(px === null) px = m.t >= B - EPS ? endX - 6 : bs.getNoteStartX() + (endX - bs.getNoteStartX()) * m.t / B;
    ped.list.push({x: px, type: m.type, bs});
  });
}
function drawPedal(ctx, ped, endX){
  const pn = [], anchor = (x, bs) => ({x, getAbsoluteX(){ return this.x; }, checkStave: () => bs});
  ped.list.forEach(p => {
    const down = pn.length % 2 === 1, a = anchor(p.x, p.bs);
    if(p.type === 'change' && down) pn.push(a, a);
    else if(p.type === 'stop' ? down : !down) pn.push(a);
  });
  if(pn.length % 2 === 1) pn.push(anchor(endX - 6, ped.list[ped.list.length - 1].bs));
  // VexFlow verlangt aufsteigende Punkte: nach „Ped.“ etwa 26 px Platz, nach einer Kerbe 5 px
  let e = -Infinity;
  pn.forEach((a, k) => { if(a.x < e) a.x = e; e = k % 2 === 0 ? a.x + (pn[k - 1] === a ? 5 : 26) : a.x + (pn[k + 1] === a ? -5 : 0); });
  try {
    const pm = new VF.PedalMarking(pn); pm.setType(VF.PedalMarking.type.MIXED);
    pm.setLine(Math.max(0, Math.ceil((ped.low - 11) / 10)));
    pm.setContext(ctx).draw();
  } catch (err) { console.warn('Pedalzeichen:', err); }
}

/* Liedtext unter der linken Hand: am Ton, der dort beginnt (links zuerst), sonst anteilig im Takt.
   Gezeichnet wird je Zeile unter allem anderen (auch dem Pedal); je Strophe eine Textreihe. */
function lyricAnchors(bar, bs, endX, list){
  const B = bar.ts.num * 4 / bar.ts.den, x0 = bs.getNoteStartX();
  bar.lyrics.forEach(l => {
    let ev = null;
    for(const h of ['lh', 'rh']){ ev = bar.hands[h].find(e => Math.abs(e.on - l.on) < EPS && e.midi.length && e._vf); if(ev) break; }
    if(!ev) for(const h of ['lh', 'rh']){ ev = bar.hands[h].find(e => Math.abs(e.on - l.on) < EPS && e._vf); if(ev) break; }
    const x = ev ? ev._vf.getAbsoluteX() - 2 : x0 + (endX - 10 - x0) * l.on / B;
    list.push({x, text: l.text, v: l.v || 0});
  });
}
function drawLyrics(ctx, svg, list, guess){
  let y = guess;
  try { const bb = svg.getBBox(); if(bb && bb.height) y = bb.y + bb.height + 8; } catch (e) {}
  ctx.save(); ctx.setFillStyle('#111'); ctx.setFont('Arial', 13);
  const ends = [];
  list.sort((a, b) => a.v - b.v || a.x - b.x).forEach(l => {
    let w = 0; try { w = ctx.measureText(l.text).width; } catch (e) {}
    if(!w) w = l.text.length * 6.6;
    const x = Math.max(l.x, ends[l.v] === undefined ? -Infinity : ends[l.v] + 6);
    ctx.fillText(l.text, x, y + 13 + l.v * 17);
    ends[l.v] = x + w;
  });
  ctx.restore();
}

/* ---------- Beim Abspielen den klingenden Takt markieren ---------- */
export function highlight(gi){
  const L = layout[gi];
  if(!L){ if(hlEl) hlEl.style.display = 'none'; return; }
  if(!hlEl || hlEl.parentNode !== L.div){
    if(hlEl) hlEl.remove();
    hlEl = document.createElement('div'); hlEl.className = 'hl'; L.div.appendChild(hlEl);
    const r = L.div.getBoundingClientRect();
    if(!document.body.classList.contains('probe') && (r.top < 90 || r.bottom > window.innerHeight)) L.div.scrollIntoView({block: 'center', behavior: reduced ? 'auto' : 'smooth'});
  }
  Object.assign(hlEl.style, {display: 'block', left: L.l + '%', width: L.w + '%', top: L.t + '%', height: L.h + '%'});
}

/* ---------- Takt antippen: anhören, Zeile in Schleife, Rhythmus (Text-Tab und PDF) ---------- */
const rhythmName = r => (BAR_RHYTHMS.find(x => x[0] === r) || ['', r])[1];
const ownRhythms = srcs => [...new Set(srcs.filter(x => x.bar.rhythm).map(x => rhythmName(x.bar.rhythm)))];
function syncBarUI(reopen){
  layout.forEach((L, gi) => {
    if(!L) return;
    const srcs = app.barSrc[gi] || [], own = ownRhythms(srcs);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rtap'; b.dataset.gi = gi;
    b.setAttribute('aria-label', `Takt ${gi + 1}: anhören oder üben${srcs.length ? `, Rhythmus ändern${own.length ? ` (jetzt ${own.join(', ')})` : ''}` : ''}`);
    b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
    Object.assign(b.style, {left: L.l + '%', width: L.w + '%', top: L.t + '%', height: L.h + '%'});
    if(own.length){ const m = document.createElement('span'); m.className = 'rmark'; m.textContent = own.join(' · '); b.appendChild(m); }
    L.div.appendChild(b);
  });
  updateBarHint();
  if(reopen >= 0) openBarMenu(reopen, menuFocus);
  menuFocus = null;
}
function updateBarHint(){
  const h = $('barHint'), seen = new Set();
  h.hidden = !app.lastScore;
  h.textContent = '';
  app.barSrc.forEach(a => a.forEach(x => { if(x.bar.rhythm) seen.add(x.t.id + ':' + x.src); }));
  const n = seen.size, rh = app.barSrc.some(a => a.length);
  if(!n) h.append(rh ? 'Tipp: Einen Takt antippen, um ab dort anzuhören, die Zeile in Schleife zu üben oder den Rhythmus nur dort zu ändern.'
    : 'Tipp: Einen Takt antippen, um ab dort anzuhören oder die Zeile in Schleife zu üben.');
  else {
    h.append(`${n} ${n === 1 ? 'Takt hat' : 'Takte haben'} einen eigenen Rhythmus (Takt antippen zum Ändern). `);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = 'Alle zurücksetzen';
    b.addEventListener('click', () => { new Set(app.barSrc.flatMap(a => a.map(x => x.t))).forEach(t => { t.rhythms = []; }); render(); save(); });
    h.append(b);
  }
}
function lineBars(gi){ const d = layout[gi] && layout[gi].div; const a = []; layout.forEach((L, j) => { if(L && L.div === d) a.push(j); }); return a; }
function openBarMenu(gi, focus){
  closeBarMenu();
  const srcs = app.barSrc[gi] || [], L = layout[gi], box = $('score'); if(!L || !app.lastScore) return;
  const o = app.lastScore.o, global = o.rhythm, list = BAR_RHYTHMS.filter(x => x[0] !== '3' || tripOK(o));
  const line = lineBars(gi), a = line[0] + 1, b = line[line.length - 1] + 1;
  const same = []; app.barSrc.forEach((arr, j) => { if(j !== gi && arr.some(y => srcs.some(x => x.t === y.t && x.src === y.src))) same.push(j + 1); });
  const m = document.createElement('div'); m.id = 'barMenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', `Takt ${gi + 1}`);
  m.innerHTML = `<div class="bmh"><span>Takt ${gi + 1}</span><button type="button" class="sq" data-x aria-label="Schließen">✕</button></div>
    <div class="bma"><button type="button" class="pri" data-act="from">Ab hier anhören</button><button type="button" data-act="loop">${a === b ? 'Diesen Takt' : `Diese Zeile (Takt ${a}–${b})`} in Schleife üben</button></div>` +
    (srcs.length ? `<p class="bmt">Rhythmus in diesem Takt</p>` + srcs.map((x, si) => { const cur = x.bar.rhythm || global;
      return (srcs.length > 1 ? `<p class="bmt">${escH(x.t.name)}</p>` : '') + `<div class="bmg" role="group" aria-label="Rhythmus ${escH(x.t.name)}">` +
        list.map(([v, l]) => `<button type="button" data-s="${si}" data-r="${v}" aria-pressed="${v === cur}">${l}</button>`).join('') +
        `<button type="button" data-s="${si}" data-r="" ${x.bar.rhythm ? '' : 'disabled'}>Zurücksetzen</button></div>`; }).join('') +
    `<p class="bmn">Gilt nur für diesen Takt${srcs.length > 1 ? ' der jeweiligen Spur' : ''}${same.length ? `, auch in ${same.length > 1 ? 'seinen Wiederholungen' : 'seiner Wiederholung'} (Takt ${same.slice(0, 6).join(', ')}${same.length > 6 ? ' …' : ''})` : ''}. Sonst gilt unter „Mehr Einstellungen“: ${escH($('rhythm').selectedOptions[0].text)}.</p>` : '');
  m.addEventListener('click', e => {
    const btn = e.target.closest('button'); if(!btn) return;
    if(btn.hasAttribute('data-x')){ closeBarMenu(true); return; }
    if(btn.dataset.act === 'from'){ closeBarMenu(); playFrom(gi); return; }
    if(btn.dataset.act === 'loop'){ closeBarMenu(); loopBars(a, b); return; }
    const x = srcs[+btn.dataset.s]; if(!x) return;
    x.t.rhythms = setBarRhythm(x.t.rhythms, x.src, x.bar.sig, btn.dataset.r, global);
    menuGi = gi; menuFocus = {s: btn.dataset.s, r: btn.dataset.r}; render(); save();   // zeichnet neu und öffnet das Menü für denselben Takt wieder
  });
  box.appendChild(m);
  const br = box.getBoundingClientRect(), dr = L.div.getBoundingClientRect();
  m.style.left = Math.max(0, Math.min(dr.left - br.left + L.l / 100 * dr.width, box.clientWidth - m.offsetWidth)) + 'px';
  m.style.top = Math.round(dr.top - br.top + (L.t + L.h) / 100 * dr.height + 4) + 'px';
  menuGi = gi;
  const tap = L.div.querySelector(`.rtap[data-gi="${gi}"]`); if(tap){ tap.classList.add('on'); tap.setAttribute('aria-expanded', 'true'); }
  const f = (focus && m.querySelector(`[data-s="${focus.s}"][data-r="${focus.r}"]`)) || m.querySelector('[data-act=from]');
  if(f && !f.disabled) f.focus({preventScroll: true});
  const r = m.getBoundingClientRect(); if(r.bottom > window.innerHeight || r.top < 0) m.scrollIntoView({block: 'nearest', behavior: reduced ? 'auto' : 'smooth'});
}
export function closeBarMenu(back){
  const m = $('barMenu'); if(m) m.remove();
  const tap = document.querySelector('#score .rtap.on');
  if(tap){ tap.classList.remove('on'); tap.setAttribute('aria-expanded', 'false'); if(back) tap.focus({preventScroll: true}); }
  menuGi = -1;
}

export function initNotenbild(){
  $('score').addEventListener('click', e => {
    const b = e.target.closest('.rtap'); if(!b) return;
    const gi = +b.dataset.gi;
    if(menuGi === gi) closeBarMenu(true); else openBarMenu(gi);
  });
  document.addEventListener('pointerdown', e => { if(menuGi >= 0 && !(e.target.closest && e.target.closest('#barMenu, #score .rtap'))) closeBarMenu(); });
  document.addEventListener('keydown', e => { if(e.key === 'Escape' && menuGi >= 0) closeBarMenu(true); });
  const visible = () => !$('s-noten').hidden;
  on('render', () => { dirty = true; if(visible()) drawScore(false); });
  on('screen', name => { if(name === 'noten' && dirty) drawScore(false); });
  on('playBar', highlight);
  on('title', () => { dirty = true; });
  let lastW = 0;
  new ResizeObserver(() => {
    const w = $('score').clientWidth;
    if(w && Math.abs(w - lastW) > 8){ lastW = w; if(app.lastScore && visible()) drawScore(false); }
  }).observe($('score'));
}
