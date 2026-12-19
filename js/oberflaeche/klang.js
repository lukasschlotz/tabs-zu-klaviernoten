/* Anhören, Üben (Übe-Leiste) und Vorhören einer einzelnen Spur */
import { playPlan, planBar, sampleFor, sectionRanges, mergeTracks, expandBars } from '../kern/index.js';
import { $, escH, setStatus, statusText, on, emit } from './basis.js';
import { app, trackBars, opts, bpmNow } from './zustand.js';

let ac = null, play = null;
export const playing = () => play ? {what: play.what, id: play.id} : null;
export function audioCtx(){
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  try { if(navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iPhone/iPad: auch bei Stummschaltung hörbar
  if(ac.resume) ac.resume().catch(() => {});
  return ac;
}

/* ---------- Stimmen ---------- */
function voice(n, t0, out, live){
  const st = t0 + n.st, en = t0 + Math.max(n.en, n.st + 0.12);
  const f = 440 * Math.pow(2, (n.m - 69) / 12), peak = n.m < 48 ? 0.55 : 0.42;
  const g = ac.createGain(); g.connect(out);
  g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(peak, st + 0.006);
  g.gain.setTargetAtTime(peak * 0.22, st + 0.006, 0.55); g.gain.setTargetAtTime(0, en, 0.07);
  const o1 = ac.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f; o1.connect(g);
  const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
  const g2 = ac.createGain(); g2.gain.value = 0.3; o2.connect(g2); g2.connect(g);
  [o1, o2].forEach(o => { o.start(st); o.stop(en + 0.6); o._end = en + 0.6; live.push(o); });
}
// Klavierklang (Salamander Grand Piano): wird erst beim ersten Anhören geladen, nur die Töne, die das Stück braucht
const KLANG = 'klang/salamander/', piano = {}, pianoLoad = {};
let decodeQ = Promise.resolve();
function loadSamples(names){
  return Promise.all(names.map(k => pianoLoad[k] || (pianoLoad[k] = fetch(KLANG + k + '.mp3')
    .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then(buf => {   // nacheinander entpacken, damit nie alle langen Aufnahmen zugleich im Speicher liegen
      const p = decodeQ.then(() => new Promise((res, rej) => { const q = ac.decodeAudioData(buf, res, rej); if(q && q.catch) q.catch(() => {}); })).then(trimSample);
      decodeQ = p.catch(() => {}); return p;
    })
    .then(b => { piano[k] = b; }, e => { delete pianoLoad[k]; throw e; }))));
}
function trimSample(b){   // Stille am Anfang (mp3-Vorlauf) weg, auf höchstens 6 s kürzen und ausblenden: spart Speicher, wichtig fürs iPad
  const sr = b.sampleRate, d = b.getChannelData(0), max = Math.floor(sr * 6), fade = sr;
  let off = 0; for(let i = 0, n = Math.min(d.length, Math.floor(sr * 0.15)); i < n; i++) if(Math.abs(d[i]) > 0.004){ off = Math.max(0, i - 24); break; }
  const len = Math.min(b.length - off, max), out = ac.createBuffer(b.numberOfChannels, len, sr);
  for(let c = 0; c < b.numberOfChannels; c++){
    const x = out.getChannelData(c); x.set(b.getChannelData(c).subarray(off, off + len));
    if(b.length - off > max) for(let i = 0; i < fade; i++) x[len - fade + i] *= 1 - i / fade;
  }
  return out;
}
function pianoVoice(n, t0, out, live){
  const s = sampleFor(n.m), buf = piano[s.name];
  if(!buf){ voice(n, t0, out, live); return; }
  const st = t0 + n.st, en = t0 + Math.max(n.en, n.st + 0.1);
  const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = s.rate;
  const g = ac.createGain(); g.gain.setValueAtTime(0.9, st); g.gain.setTargetAtTime(0, en, 0.09);
  src.connect(g); g.connect(out);
  const stop = Math.min(en + 0.8, st + buf.duration / s.rate);
  src.start(st); src.stop(stop); src._end = stop; live.push(src);
}
export function clickVoice(c, t0, out, live){
  const st = t0 + c.t, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.value = c.down ? 1760 : 1175;
  g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(c.down ? 0.9 : 0.6, st + 0.002); g.gain.exponentialRampToValueAtTime(0.001, st + 0.07);
  o.connect(g); g.connect(out); o.start(st); o.stop(st + 0.08); o._end = st + 0.08; live.push(o);
}

/* ---------- Üben: Tempo, Einzähler, Schleife, Hände, Klang (gemerkt für alle Songs) ---------- */
const UKEY = 'tabklavier.ueben';
export const U = {speed: 100, countIn: 0, hands: 'both', sound: 'piano', loop: false, from: 0, to: 0};
function saveUeben(){ try { localStorage.setItem(UKEY, JSON.stringify({speed: String(U.speed), countIn: String(U.countIn), hands: U.hands, sound: U.sound})); } catch (e) {} }
export function restoreUeben(){
  try {
    const s = JSON.parse(localStorage.getItem(UKEY) || 'null');
    if(s){
      const sp = +s.speed; if(sp >= 40 && sp <= 200) U.speed = sp;
      if(['0', '1', '2'].includes(String(s.countIn))) U.countIn = +s.countIn;
      if(['both', 'rh', 'lh'].includes(s.hands)) U.hands = s.hands;
      if(['piano', 'synth'].includes(s.sound)) U.sound = s.sound;
    }
  } catch (e) {}
  $('sound').value = U.sound;
  showUeben();
}
const handOn = (h, mode) => mode === 'both' || mode === h ? 1 : 0;
function rangeText(){
  const n = app.lastScore ? app.lastScore.bars.length : 0;
  if(!U.from && !U.to) return 'Ganzes Stück';
  const a = U.from || 1, b = U.to || n;
  const sec = app.lastScore ? sectionRanges(app.lastScore.bars).find(s => s.from === a && s.to === b) : null;
  return sec ? sec.label : a === b ? `Takt ${a}` : `Takt ${a}–${b}`;
}
export function showUeben(){
  $('speedOut').textContent = `${U.speed} % · ${Math.round(bpmNow() * U.speed / 100)} BPM`;
  $('slower').disabled = U.speed <= 40; $('faster').disabled = U.speed >= 200;
  $('loopBtn').setAttribute('aria-pressed', String(U.loop));
  $('countBtn').setAttribute('aria-pressed', String(U.countIn > 0));
  $('handsSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === U.hands)));
  $('rangeBtn').textContent = rangeText();
  $('from').value = U.from || ''; $('to').value = U.to || '';
  const v = (U.from || '') + '-' + (U.to || ''), sel = $('section');
  sel.value = [...sel.options].some(o => o.value === v) ? v : '';
}
// Nach jedem Umrechnen: Abschnitte und Taktbereich an das Stück anpassen
function uebenBars(){
  const n = app.lastScore ? app.lastScore.bars.length : 0, sel = $('section');
  sel.innerHTML = '<option value="">Ganzes Stück</option>' + (app.lastScore ? sectionRanges(app.lastScore.bars) : []).map(s =>
    `<option value="${s.from}-${s.to}">${escH(s.label)} (${s.to > s.from ? `Takt ${s.from}–${s.to}` : `Takt ${s.from}`})</option>`).join('');
  ['from', 'to'].forEach(id => { $(id).max = n || ''; });
  if(U.from > n) U.from = 0; if(U.to > n) U.to = 0;
  showUeben();
}
function setRange(a, b){ U.from = a || 0; U.to = b || 0; if(U.from && U.to && U.to < U.from) [U.from, U.to] = [U.to, U.from]; showUeben(); }

/* ---------- Abspielen ---------- */
function showPlay(){
  const p = playing(), score = p && p.what === 'score';
  $('btnPlay').classList.toggle('on', !!score);
  $('btnPlay').querySelector('span').textContent = score ? 'Stopp' : 'Anhören';
  $('uebe').classList.toggle('on', !!score);
  if(!score) $('uebePos').textContent = 'Üben';
  emit('play', p);
}
function start(bars, o, what, id){
  if(!audioCtx()){ setStatus('Dieser Browser kann keinen Ton abspielen.', true); return; }
  const plan = playPlan(bars, {bpm: bpmNow(), speed: o.speed, from: o.from, to: o.to, countIn: o.countIn});
  if(!(plan.len > 0)) return;
  const me = play = {wait: true, what, id, o};
  showPlay();
  const go = () => { if(play === me) runPlan(plan, o, me); };
  const need = U.sound === 'piano' ? [...new Set(plan.notes.map(n => sampleFor(n.m).name))].filter(k => !piano[k]) : [];
  if(!need.length){ go(); return; }
  const before = statusText(), wait = 'Lade Klavierklang …';
  setStatus(wait);
  loadSamples(need).then(() => { if(statusText() === wait) setStatus(before); go(); }, e => {
    console.warn('Klavierklang:', e);
    setStatus('Der Klavierklang ließ sich nicht laden, darum klingt es einfacher. Einmal mit Internet anhören, danach klappt er auch offline.', true);
    go();
  });
}
function runPlan(plan, o, me){
  const t0 = ac.currentTime + 0.12;
  const master = ac.createGain(); master.gain.value = U.sound === 'piano' ? 0.7 : 0.3;
  const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
  const hg = {};
  for(const h of ['rh', 'lh']){ hg[h] = ac.createGain(); hg[h].gain.value = me.what === 'score' ? handOn(h, U.hands) : 1; hg[h].connect(master); }
  const sing = U.sound === 'piano' ? pianoVoice : voice;
  const live = []; let ni = 0, ci = 0, pass = 0;
  const loop = () => me.what === 'score' && o.loop && U.loop;
  const tick = () => {
    const now = ac.currentTime - t0, ahead = now + 0.6;
    while(ci < plan.clicks.length && plan.clicks[ci].t < ahead){ clickVoice(plan.clicks[ci], t0, master, live); ci++; }
    for(;;){
      const base = plan.pre + pass * plan.len;
      if(ni < plan.notes.length){ const n = plan.notes[ni]; if(base + n.st >= ahead) break; sing(n, t0 + base, hg[n.h], live); ni++; }
      else if(loop() && base + plan.len < ahead){ pass++; ni = 0; }
      else break;
    }
    const c = ac.currentTime; let k = 0; for(const x of live) if(x._end > c) live[k++] = x; live.length = k;
    if(!loop() && now > plan.pre + (pass + 1) * plan.len + 0.4) stopPlay();
  };
  Object.assign(me, {wait: false, master, live, hg, iv: setInterval(tick, 100), raf: 0});
  tick();
  if(me.what !== 'score') return;
  let cur = -2;
  const n = app.lastScore ? app.lastScore.bars.length : 0;
  const frame = () => {
    if(play !== me) return;
    const now = ac.currentTime - t0, bi = now < plan.pre + (pass + 1) * plan.len ? planBar(plan, now, true) : -1;
    if(bi !== cur){ cur = bi; emit('playBar', bi); $('uebePos').textContent = bi >= 0 ? `Takt ${bi + 1} von ${n}` : now < plan.pre ? 'Einzählen …' : 'Üben'; }
    me.raf = requestAnimationFrame(frame);
  };
  me.raf = requestAnimationFrame(frame);
}
export function stopPlay(){
  if(!play) return;
  const p = play; play = null;
  clearInterval(p.iv); cancelAnimationFrame(p.raf);
  try { p.master.disconnect(); } catch (e) {}
  (p.live || []).forEach(o => { try { o.stop(); } catch (e) {} });
  if(p.what === 'score') emit('playBar', -1);
  showPlay();
}
/* Das ganze Stück (oder den Übe-Bereich) anhören */
export function playScore(from, to, loop){
  stopPlay();
  if(!app.lastScore) return;
  start(app.lastScore.bars, {speed: U.speed / 100, from: from !== undefined ? from : U.from, to: to !== undefined ? to : U.to, countIn: U.countIn, loop: loop !== undefined ? loop : true}, 'score');
}
export function togglePlay(){ if(play && play.what === 'score') stopPlay(); else playScore(); }
// Nach einer Änderung neu starten: mit demselben Bereich (Tempo, Klang) oder mit dem neuen Übe-Bereich
export function replay(newRange){ if(play && play.what === 'score'){ const o = play.o; if(newRange) playScore(); else playScore(o.from, o.to, o.loop); } }
/* Ab einem Takt anhören (Takt-Menü) */
export function playFrom(gi){ playScore(gi + 1, U.loop && U.to > gi ? U.to : 0, false); }
/* Takte in Schleife üben (Takt-Menü: eine Zeile) */
export function loopBars(a, b){ U.loop = true; setRange(a, b); playScore(); }
/* Eine Spur allein vorhören (Schritt 2) */
export function previewTrack(t){
  if(play && play.what === 'track' && play.id === t.id){ stopPlay(); return; }
  stopPlay();
  const o = opts();
  let bars = trackBars(t, o); if(o.repeats === 'expand') bars = expandBars(bars);
  const {bars: merged} = mergeTracks([{bars, role: t.role === 'none' ? 'auto' : t.role, offset: 0}], o);   // „Nur Text“ trotzdem vorhören
  if(!merged.some(b => b.hands.rh.some(e => e.midi.length) || b.hands.lh.some(e => e.midi.length))){ setStatus('Diese Spur hat noch keine Töne.', true); return; }
  start(merged, {speed: 1, from: 0, to: 0, countIn: 0, loop: false}, 'track', t.id);
}

export function initKlang(){
  $('btnPlay').addEventListener('click', togglePlay);
  $('slower').addEventListener('click', () => { U.speed = Math.max(40, Math.ceil(U.speed / 10) * 10 - 10); saveUeben(); showUeben(); replay(); });
  $('faster').addEventListener('click', () => { U.speed = Math.min(200, Math.floor(U.speed / 10) * 10 + 10); saveUeben(); showUeben(); replay(); });
  $('loopBtn').addEventListener('click', () => { U.loop = !U.loop; showUeben(); if(U.loop && play && play.what === 'score' && !play.o.loop) replay(true); });
  $('countBtn').addEventListener('click', () => { U.countIn = U.countIn ? 0 : 1; saveUeben(); showUeben(); });
  $('handsSeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if(!b) return;
    U.hands = b.dataset.v; saveUeben(); showUeben();
    if(play && play.hg && play.what === 'score') for(const h of ['rh', 'lh']) play.hg[h].gain.setTargetAtTime(handOn(h, U.hands), ac.currentTime, 0.02);
  });
  $('sound').addEventListener('change', () => { U.sound = $('sound').value; saveUeben(); replay(); });
  $('bpm').addEventListener('input', showUeben);
  const pop = $('rangePop'), rb = $('rangeBtn');
  const closePop = back => { pop.hidden = true; rb.setAttribute('aria-expanded', 'false'); if(back) rb.focus(); };
  rb.addEventListener('click', () => { const open = pop.hidden; pop.hidden = !open; rb.setAttribute('aria-expanded', String(open)); if(open) $('section').focus(); });
  pop.addEventListener('keydown', e => { if(e.key === 'Escape') closePop(true); });
  document.addEventListener('pointerdown', e => { if(!pop.hidden && !pop.contains(e.target) && e.target !== rb) closePop(false); });
  $('section').addEventListener('change', () => { const [a, b] = $('section').value.split('-'); setRange(+a || 0, +b || 0); replay(true); });
  ['from', 'to'].forEach(id => $(id).addEventListener('change', () => {
    const n = app.lastScore ? app.lastScore.bars.length : 0, v = id => Math.max(0, Math.min(n, parseInt($(id).value, 10) || 0));
    setRange(v('from'), v('to')); replay(true);
  }));
  on('render', uebenBars);
  on('beforeOpen', () => { stopPlay(); U.from = U.to = 0; U.loop = false; });
  on('screen', () => stopPlay());
}
