/* MP3 → Akkorde und Basslinie (Stufe 1, ohne Spurtrennung). Reiner Rechenteil ohne DOM, läuft im Worker und in den Tests.
   Zeiten in Sekunden, Tonhöhen als MIDI-Nummern; Takte und Notenwerte wie im übrigen Kern in Vierteln (ein Schlag = eine Viertel).
   Grundlage ist der Machbarkeitstest (prototypes/mp3-test/mp3lib.js). */
import { EPS } from './tonhoehen.js';

/* ---------- Kleine Signalwerkzeuge ---------- */
export function fft(re, im){
  const n = re.length;
  for(let i = 1, j = 0; i < n; i++){
    let bit = n >> 1; for(; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if(i < j){ let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for(let len = 2; len <= n; len <<= 1){
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for(let i = 0; i < n; i += len){
      let cr = 1, ci = 0;
      for(let k = 0; k < h; k++){
        const a = i + k, b = a + h, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
/* Einsatzstärke (spektraler Fluss, log-komprimiert). bands: [[fmin,fmax], …] ergibt je Band eine Kurve. */
export function onsetEnv(x, sr, o){
  o = o || {};
  const n = o.n || 1024, hop = o.hop || Math.round(sr / 100), bands = o.bands || [[0, sr / 2]];
  const frames = Math.max(0, Math.floor((x.length - n) / hop) + 1), half = n >> 1;
  const win = new Float32Array(n); for(let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  const re = new Float32Array(n), im = new Float32Array(n), prev = new Float32Array(half), cur = new Float32Array(half);
  const env = bands.map(() => new Float32Array(frames));
  const bb = bands.map(([a, b]) => [Math.max(1, Math.floor(a / sr * n)), Math.min(half, Math.ceil(b / sr * n))]);
  for(let f = 0; f < frames; f++){
    const off = f * hop;
    for(let i = 0; i < n; i++){ re[i] = x[off + i] * win[i]; im[i] = 0; }
    fft(re, im);
    for(let k = 0; k < half; k++) cur[k] = Math.log(1 + 100 * Math.hypot(re[k], im[k]));
    if(f) bb.forEach(([a, b], j) => { let s = 0; for(let k = a; k < b; k++){ const d = cur[k] - prev[k]; if(d > 0) s += d; } env[j][f] = s; });
    prev.set(cur);
  }
  return {env, fps: sr / hop};
}
// Ortsmittel abziehen, auf Streuung 1 bringen
export function normEnv(e, fps){
  const w = Math.max(1, Math.round(fps * 0.5)), out = new Float32Array(e.length);
  const pre = new Float64Array(e.length + 1); for(let i = 0; i < e.length; i++) pre[i + 1] = pre[i] + e[i];
  for(let i = 0; i < e.length; i++){ const a = Math.max(0, i - w), b = Math.min(e.length, i + w + 1); out[i] = Math.max(0, e[i] - (pre[b] - pre[a]) / (b - a)); }
  let m = 0; for(const v of out) m += v * v; m = Math.sqrt(m / Math.max(1, out.length)) || 1;
  for(let i = 0; i < out.length; i++) out[i] /= m;
  return out;
}

/* ---------- Tempo und Schläge (Autokorrelation, dann dynamische Programmierung nach Ellis 2007) ---------- */
export function estimateTempo(env, fps, o){
  o = o || {};
  const lo = o.min || 60, hi = o.max || 220, center = o.center || 120;
  const minLag = Math.floor(fps * 60 / hi), maxLag = Math.ceil(fps * 60 / lo);
  // Autokorrelation ohne Gleichanteil: sonst sehen alle Abstände ähnlich gut aus und die Vorliebe für 120 entscheidet allein
  let mean = 0; for(const v of env) mean += v; mean /= Math.max(1, env.length);
  const AC = new Map(), ac = l => {
    l = Math.round(l); if(AC.has(l)) return AC.get(l);
    let s = 0; for(let i = l; i < env.length; i++) s += (env[i] - mean) * (env[i - l] - mean);
    const v = s / Math.max(1, env.length - l); AC.set(l, v); return v;
  };
  let best = minLag, bs = -Infinity;
  for(let lag = minLag; lag <= maxLag; lag++){
    const bpm = fps * 60 / lag, prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / center) / 1.2, 2));
    // Ein Schlag wird gestützt von der doppelten Periode (Halbe) und von seinen Achteln (halbe Periode);
    // liegt dagegen ein Drittel des Abstands deutlich höher, ist es ein Dreier-Abstand (z. B. drei Achtel) und kein Schlag
    const s = (ac(lag) + 0.5 * ac(2 * lag) + 0.5 * ac(lag / 2) - 0.5 * Math.max(0, ac(lag / 3))) * prior;
    if(s > bs){ bs = s; best = lag; }
  }
  // Parabel durch die Nachbarn für einen genaueren Wert
  const y0 = ac(best - 1), y1 = ac(best), y2 = ac(best + 1), den = y0 - 2 * y1 + y2;
  const lag = den < 0 ? best + 0.5 * (y0 - y2) / den : best;
  return {bpm: fps * 60 / lag, period: lag};
}
export function trackBeats(env, fps, bpm, o){
  o = o || {};
  const P = fps * 60 / bpm, tight = o.tightness || 100, n = env.length;
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  const lo = Math.round(P / 2), hi = Math.round(P * 2);
  for(let t = 0; t < n; t++){
    let bv = -Infinity, bi = -1;
    for(let p = t - hi; p <= t - lo; p++){
      if(p < 0) continue;
      const v = score[p] - tight * Math.pow(Math.log((t - p) / P), 2);
      if(v > bv){ bv = v; bi = p; }
    }
    score[t] = env[t] + (bi >= 0 ? Math.max(0, bv) : 0);
    back[t] = bi >= 0 && bv > 0 ? bi : -1;
  }
  // Letzter Schlag: stärkster Wert im letzten Abschnitt
  let end = n - 1, ev = -Infinity;
  for(let t = Math.max(0, n - Math.round(2 * P)); t < n; t++) if(score[t] > ev){ ev = score[t]; end = t; }
  const beats = [];
  for(let t = end; t >= 0; t = back[t]){ beats.push(t / fps); if(back[t] < 0) break; }
  beats.reverse();
  // Ruhige Ränder (Stille vor dem ersten Ton) abschneiden
  const strong = beats.map(b => env[Math.round(b * fps)] || 0), thr = 0.1;
  let a = 0, z = beats.length;
  while(a < z && strong[a] < thr) a++;
  while(z > a && strong[z - 1] < thr) z--;
  return beats.slice(a, z);
}
// Schlagzeit nach Taktzeit: Schläge (gleich Viertel) linear dazwischen, außen mit dem Randabstand fortgesetzt
export function beatPos(beats, t){
  const n = beats.length;
  if(n < 2) return 0;
  if(t <= beats[0]) return (t - beats[0]) / (beats[1] - beats[0]);
  if(t >= beats[n - 1]) return n - 1 + (t - beats[n - 1]) / (beats[n - 1] - beats[n - 2]);
  let a = 0, b = n - 1;
  while(b - a > 1){ const m = (a + b) >> 1; if(beats[m] <= t) a = m; else b = m; }
  return a + (t - beats[a]) / (beats[a + 1] - beats[a]);
}

/* ---------- Basic Pitch: Zeitachse des Tonbilds (Zeilen × 88 Tasten, A0 = MIDI 21), wie @spotify/basic-pitch ---------- */
export const BP_SR = 22050, BP_HOP = 256;
const BP_FPS = Math.floor(BP_SR / BP_HOP), BP_WIN = BP_FPS * 2;
const BP_OFF = (BP_HOP / BP_SR) * (BP_WIN - (BP_SR * 2 - BP_HOP) / BP_HOP) + 0.0018;
export const bpFrameTime = f => f * BP_HOP / BP_SR - BP_OFF * Math.floor(f / BP_WIN);
export const bpTimeFrame = t => { let f = Math.round(t * BP_SR / BP_HOP); for(let k = 0; k < 3; k++) f = Math.round((t + BP_OFF * Math.floor(f / BP_WIN)) * BP_SR / BP_HOP); return f; };
const KEY = m => m - 21;   // MIDI → Tastenindex im Tonbild
// Je Schlag (beats[i] bis beats[i+1]) zwölf Tonklassen. Das Tonbild hat überall ein Grundrauschen um 0,1;
// erst was darüber liegt, zählt (sonst gewinnen A, B, H, C, weil es von ihnen eine Taste mehr gibt). lo/hi: Tastenbereich (0 = A0).
export function beatChroma(frames, beats, o){
  o = o || {};
  const pow = o.pow || 1, lo = o.lo || 0, hi = o.hi || 88, floor = o.floor == null ? 0.25 : o.floor, out = [];
  for(let i = 0; i < beats.length - 1; i++){
    const c = new Float64Array(12), a = Math.max(0, bpTimeFrame(beats[i])), b = Math.min(frames.length, bpTimeFrame(beats[i + 1]));
    for(let f = a; f < b; f++){ const row = frames[f]; for(let p = lo; p < hi; p++){ const v = row[p] - floor; if(v > 0) c[(p + 21) % 12] += Math.pow(v, pow); } }
    const n = Math.max(1, b - a); for(let k = 0; k < 12; k++) c[k] /= n;
    out.push(c);
  }
  return out;
}

/* ---------- Akkorde: Dur/Moll-Vorlagen, Bass stützt den Grundton, Viterbi glättet ---------- */
const NAMES_S = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NAMES_F = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const CHORDS = (() => {
  const a = [];
  for(let r = 0; r < 12; r++){ a.push({root: r, q: '', iv: [0, 4, 7]}); a.push({root: r, q: 'm', iv: [0, 3, 7]}); }
  return a;
})();
export const chordName = (c, flats) => c ? (flats ? NAMES_F : NAMES_S)[c.root] + c.q : 'N.C.';
function cos(a, b){ let s = 0, x = 0, y = 0; for(let i = 0; i < 12; i++){ s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return x && y ? s / Math.sqrt(x * y) : 0; }
export function chordScores(harm, bass, o){
  o = o || {};
  // Rock-Gitarren spielen oft Powerchords ohne Terz: Grundton und Quinte zählen mehr, den Grundton liefert vor allem der Bass
  const wb = o.bassWeight == null ? 0.35 : o.bassWeight, w3 = o.thirdWeight == null ? 0.9 : o.thirdWeight;
  const tpl = CHORDS.map(c => { const t = new Float64Array(12); t[c.root] = 1; t[(c.root + c.iv[1]) % 12] = w3; t[(c.root + 7) % 12] = 0.9; return t; });
  return harm.map((h, i) => {
    const b = bass && bass[i]; let bm = 0; if(b) for(const v of b) if(v > bm) bm = v;
    return tpl.map((t, k) => cos(h, t) + (bm > 0 ? wb * b[CHORDS[k].root] / bm : 0));
  });
}
export function viterbi(scores, change){
  const n = scores.length, K = n ? scores[0].length : 0;
  if(!n) return [];
  let prev = scores[0].slice(); const back = [];
  for(let i = 1; i < n; i++){
    const cur = new Array(K), bk = new Int32Array(K);
    let bestK = 0; for(let k = 1; k < K; k++) if(prev[k] > prev[bestK]) bestK = k;
    for(let k = 0; k < K; k++){
      const stay = prev[k], jump = prev[bestK] - change;
      if(stay >= jump){ cur[k] = stay + scores[i][k]; bk[k] = k; } else { cur[k] = jump + scores[i][k]; bk[k] = bestK; }
    }
    back.push(bk); prev = cur;
  }
  let k = 0; for(let j = 1; j < K; j++) if(prev[j] > prev[k]) k = j;
  const path = [k];
  for(let i = n - 2; i >= 0; i--){ k = back[i][k]; path.push(k); }
  return path.reverse();
}
// Tonart grob aus der Summe aller Chroma (Krumhansl-Profile), für die Schreibweise mit b oder #
const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export function keyOf(chromas, bass){
  const tot = new Float64Array(12); chromas.forEach(c => { for(let k = 0; k < 12; k++) tot[k] += c[k]; });
  if(bass && bass.length){
    let hm = 1e-9; tot.forEach(v => { if(v > hm) hm = v; });
    const bt = new Float64Array(12); bass.forEach(c => { for(let k = 0; k < 12; k++) bt[k] += c[k]; });
    let btm = 1e-9; bt.forEach(v => { if(v > btm) btm = v; });
    for(let k = 0; k < 12; k++) tot[k] = tot[k] / hm + 1.5 * bt[k] / btm;
  }
  let best = {r: 0, minor: false, s: -Infinity};
  for(let r = 0; r < 12; r++) for(const minor of [false, true]){
    const p = minor ? KMIN : KMAJ, t = new Float64Array(12); for(let k = 0; k < 12; k++) t[(k + r) % 12] = p[k];
    const s = cos(tot, t); if(s > best.s) best = {r, minor, s};
  }
  const majR = best.minor ? (best.r + 3) % 12 : best.r;
  best.flats = [5, 10, 3, 8, 1].includes(majR);
  best.name = (best.flats ? NAMES_F : NAMES_S)[best.r].replace('B', 'H').replace('Hb', 'B') + (best.minor ? '-Moll' : '-Dur');
  return best;
}
// Leiter-eigene Akkorde einer Tonart (Dur-Grundton r): I ii iii IV V vi, dazu die Dur-Dominante der Moll-Parallele
export function diatonic(r){
  const set = new Set([[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [4, '']].map(([iv, q]) => ((r + iv) % 12) + q));
  return c => set.has(c.root + c.q);
}
export function detectChords(harm, bass, o){
  o = o || {};
  const sc = chordScores(harm, bass, o);
  // Kleiner Vorzug für Akkorde der Tonart: seltene Fehlgriffe wie Db oder F#m fallen weg, deutliche Ausweichungen bleiben
  const kb = o.keyBonus == null ? 0.05 : o.keyBonus;
  if(o.key && kb){
    const inKey = diatonic(o.key.minor ? (o.key.r + 3) % 12 : o.key.r);
    sc.forEach(row => row.forEach((v, k) => { if(inKey(CHORDS[k])) row[k] = v + kb; }));
  }
  const energy = harm.map(h => h.reduce((a, v) => a + v, 0));
  let emax = 1e-9; energy.forEach(v => { if(v > emax) emax = v; });
  const path = viterbi(sc, o.change == null ? 0.25 : o.change);
  return path.map((k, i) => energy[i] < emax * (o.silence || 0.04) ? null : CHORDS[k]);
}
/* Akkorde je Schlag → Akkord-Sheet im Taktformat „| Am | F G |“, höchstens zwei Akkorde je Takt (erste und zweite Hälfte). */
export function chordSheet(perBeat, first, bpb, perLine){
  bpb = bpb || 4; perLine = perLine || 4;
  const bars = [], h1 = Math.ceil(bpb / 2) === bpb / 2 ? bpb / 2 : 1;
  const pick = h => { const c = {}; h.forEach(x => c[x] = (c[x] || 0) + 1); return Object.keys(c).sort((a, b) => c[b] - c[a] || h.indexOf(a) - h.indexOf(b))[0]; };
  for(let s = first; s < perBeat.length; s += bpb){
    const slice = perBeat.slice(s, s + bpb); if(!slice.length) break;
    const names = [slice.slice(0, h1), slice.slice(h1)].filter(h => h.length).map(pick);
    bars.push(names.length > 1 && names[0] !== names[1] ? names.join(' ') : names[0]);
  }
  // Stille Takte am Anfang zählen (die Spur bekommt dann so viele Takte Versatz), am Ende weglassen.
  // Mitten im Song klingt der vorige Akkord weiter: Zeilen nur aus „N.C.“ würde das Akkord-Sheet überspringen.
  let lead = 0;
  while(bars.length && bars[0] === 'N.C.'){ bars.shift(); lead++; }
  while(bars.length && bars[bars.length - 1] === 'N.C.') bars.pop();
  let last = null;
  const out = bars.map(b => b.split(' ').map(c => c === 'N.C.' ? last : (last = c)).filter((c, i, a) => c && (i === 0 || c !== a[i - 1])).join(' '));
  const lines = [];
  for(let i = 0; i < out.length; i += perLine) lines.push('| ' + out.slice(i, i + perLine).join(' | ') + ' |');
  return {text: lines.join('\n'), bars: out, lead};
}

/* ---------- Taktanfang: die Schlagphase, auf der Akkordwechsel und Bass-Einsätze am häufigsten liegen ---------- */
export function downbeatPhase(beats, feats, bpb){
  bpb = bpb || 4; const sc = new Float64Array(bpb);
  for(const f of feats) for(let i = 0; i < Math.min(beats.length, f.length); i++) sc[i % bpb] += f[i];
  let best = 0; for(let k = 1; k < bpb; k++) if(sc[k] > sc[best]) best = k;
  return {phase: best, scores: Array.from(sc)};
}
export function atBeats(env, fps, beats){ return beats.map(b => { const f = Math.round(b * fps); let m = 0; for(let k = f - 3; k <= f + 3; k++) if(env[k] > m) m = env[k]; return m; }); }
// Erster deutlicher Klang im Tonbild: eine Taste (E1 bis C7) mindestens 0,1 s lang über der Schwelle
export function firstSound(frames, o){
  o = o || {};
  const thr = o.thr || 0.5, need = o.frames || 9, lo = KEY(28), hi = KEY(96), run = new Uint16Array(88);
  for(let f = 0; f < frames.length; f++){
    const row = frames[f];
    for(let p = lo; p < hi; p++){
      run[p] = row[p] > thr ? run[p] + 1 : 0;
      if(run[p] >= need) return Math.max(0, bpFrameTime(f - need + 1));
    }
  }
  return 0;
}
// Erster deutlicher Ton einer Tonliste (für den ersten Takt)
export function firstNote(notes){
  let t = Infinity;
  for(const n of notes || []) if(n.a >= 0.3 && n.d >= 0.1 && n.t < t) t = n.t;
  return isFinite(t) ? t : 0;
}

/* ---------- Gesamtauswertung: Tempo, Schläge, Akkorde, Taktanfang ----------
   d: {frames: Tonbild (Zeilen × 88), env: [alle Frequenzen, tiefe Lage] (normEnv), fps, firstNote (s)}.
   o: {bpm (fest, sonst geschätzt), bpb (Schläge je Takt: 3 oder 4), phase (fest, sonst geschätzt)} */
export function analyseSong(d, o){
  o = o || {};
  const bpb = o.bpb === 3 ? 3 : 4, fps = d.fps, env = d.env[0], low = d.env[1] || d.env[0];
  const norm = ch => { let m = 1e-9; ch.forEach(c => c.forEach(v => { if(v > m) m = v; })); return ch.map(c => c.map(v => v / m)); };
  function grid(bpm){
    let beats = trackBeats(env, fps, bpm);
    // Vor dem ersten erkannten Schlag (z. B. Intro ohne Schlagzeug) im gleichen Abstand nach vorn weiterzählen
    if(beats.length > 8){
      const ivs = beats.slice(1, 17).map((b, i) => b - beats[i]).sort((x, y) => x - y), P = ivs[ivs.length >> 1];
      const add = []; for(let t = beats[0] - P; t > -P * 0.5; t -= P) add.unshift(Math.max(0, t));
      beats = add.concat(beats);
    }
    const harm = norm(beatChroma(d.frames, beats, {lo: KEY(48), hi: KEY(96), pow: 0.5}));
    const bass = beatChroma(d.frames, beats, {lo: KEY(28), hi: KEY(52), pow: 0.5});
    const key = keyOf(harm, bass);
    const chords = detectChords(harm, bass, {key});
    // Wie viele Schläge bleibt ein Akkord im Mittel liegen? (Median der Längen)
    const runs = []; let len = 1;
    for(let i = 1; i <= chords.length; i++){
      const a = chords[i - 1], c = chords[i];
      if(i < chords.length && a && c && a.root === c.root && a.q === c.q) len++; else { if(a) runs.push(len); len = 1; }
    }
    runs.sort((x, y) => x - y);
    return {bpm, beats, key, chords, run: runs.length ? runs[runs.length >> 1] : bpb};
  }
  // Tempo: halbes und doppeltes Tempo klingen gleich gut. Gewählt wird die Stufe, bei der ein Akkord etwa einen Takt hält.
  let g, tempoAlt = null;
  if(o.bpm) g = grid(o.bpm);
  else {
    const t = estimateTempo(env, fps).bpm, alt = t < 140 ? t * 2 : t / 2;
    const gs = [grid(t)]; if(alt >= 50 && alt <= 240) gs.push(grid(alt));
    gs.forEach(x => { x.fit = Math.abs(Math.log2(x.run / bpb)); });
    g = gs.reduce((x, y) => y.fit < x.fit - 0.01 ? y : x);
    tempoAlt = gs.map(x => +x.bpm.toFixed(1));
  }
  const {bpm, beats, key, chords} = g;
  // Taktanfang: Akkordwechsel und Einsätze in der tiefen Lage (Bass, Bassdrum)
  const lowOn = atBeats(low, fps, beats);
  const change = chords.map((c, i) => i && c && chords[i - 1] && (c.root !== chords[i - 1].root || c.q !== chords[i - 1].q) ? 1 : 0);
  const nrm = a => { const m = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length) || 1; return a.map(v => v / m); };
  const db = downbeatPhase(beats, [nrm(change).map(v => 2 * v), nrm(lowOn)], bpb);
  const phase0 = o.phase == null ? db.phase : ((o.phase % bpb) + bpb) % bpb;
  // Erster Takt: der letzte Taktanfang vor dem ersten deutlichen Ton
  const t0 = d.firstNote || 0;
  let phase = phase0; while(phase + bpb < beats.length && beats[phase + bpb] <= t0 + 0.05) phase += bpb;
  const sheet = chordSheet(chords.map(c => chordName(c, key.flats)), phase, bpb, 4);
  return {bpm, bpb, beats, phase, phase0, key: {name: key.name, flats: key.flats, r: key.r, minor: key.minor}, sheet, tempoAlt,
    chords: chords.map(c => chordName(c, key.flats))};
}

/* ---------- Töne aufs Raster (für herausgelesene Töne, etwa die Melodie in Stufe 2) und Basslinie aus dem Tonbild ---------- */
// Basic Pitch setzt Toneinsätze im Mittel gut 20 ms nach dem Schlag (gemessen an Schlagzeug und Bass): so viel früher einordnen
export const NOTE_LAG = 0.025;
// Raster: bei schnellen Stücken Achtel, sonst Sechzehntel
export const defaultGrid = bpm => bpm > 140 ? 2 : 4;
// Begleitmuster der Akkord-Spur: bei schnellen Stücken Viertel (klingt wie Achtel im halben Tempo), sonst Achtel
export const defaultPattern = bpm => bpm > 140 ? 'beats' : 'eighths';
/* notes: [{t, d, m, a}] in Sekunden (Basic Pitch). Tonumfang, Mindestdauer und -lautstärke; mono: einstimmig ('low' oder 'top') */
export function cleanNotes(notes, o){
  let ns = notes.filter(n => n.m >= (o.lo || 0) && n.m <= (o.hi || 127) && n.d >= (o.minDur || 0) && n.a >= (o.minAmp || 0)).map(n => Object.assign({}, n));
  if(o.mono){
    // Bei Überschneidung gewinnt der kräftigere Ton (Lautstärke mal Dauer); im Bass zählen tiefe Töne etwas mehr,
    // weil Basic Pitch oft den Oberton mit erwischt. Ein deutlich schwächerer Ton (z. B. der Nachhall einer Bassdrum) fällt weg;
    // ein ähnlich starker späterer Einsatz beendet den vorigen Ton.
    const power = n => n.a * Math.min(n.d, 1) * (o.mono === 'low' ? 1 + Math.max(0, 64 - n.m) / 64 : 1);
    ns = ns.sort((a, b) => power(b) - power(a) || (o.mono === 'low' ? a.m - b.m : b.m - a.m));
    const kept = [];
    for(const n of ns){
      const clash = kept.filter(k => n.t < k.t + k.d - 0.03 && k.t < n.t + n.d - 0.03);
      if(!clash.length){ kept.push(n); continue; }
      if(clash.every(k => n.t - k.t > 0.06 && power(n) >= 0.5 * power(k))){ clash.forEach(k => { k.d = Math.max(0.05, n.t - k.t); }); kept.push(n); }
    }
    ns = kept;
  }
  return ns.sort((a, b) => a.t - b.t || a.m - b.m);
}
/* Töne aufs Raster der Schläge: [{on, dur, midi}] in Vierteln ab dem ersten Taktanfang (o.first = Index des Schlags).
   Lücken bis o.legato Viertel werden geschlossen; einstimmig (o.mono) bleibt je Einsatz ein Ton. */
export function notesOnGrid(notes, o){
  const g = o.grid || 4, first = o.first || 0, lag = o.lag == null ? NOTE_LAG : o.lag;
  const snap = v => Math.round(v * g) / g, evs = new Map();
  for(const n of notes){
    const on = snap(beatPos(o.beats, n.t - lag) - first);
    let end = snap(beatPos(o.beats, n.t - lag + n.d) - first);
    if(end <= on) end = on + 1 / g;
    if(on < 0) continue;
    let e = evs.get(on); if(!e){ e = {on, end, midi: []}; evs.set(on, e); } else e.end = Math.max(e.end, end);
    if(!e.midi.includes(n.m)) e.midi.push(n.m);
  }
  const list = [...evs.values()].sort((a, b) => a.on - b.on);
  const out = [];
  list.forEach((e, i) => {
    const nx = i < list.length - 1 ? list[i + 1].on : Infinity;
    if(nx - e.end <= (o.legato || 0) + EPS) e.end = nx;
    e.end = Math.min(e.end, nx);
    e.midi.sort((a, b) => a - b);
    const ms = o.mono === 'low' ? e.midi.slice(0, 1) : o.mono ? e.midi.slice(-1) : e.midi;
    ms.forEach(m => out.push({on: e.on, dur: e.end - e.on, midi: m}));
  });
  return out;
}
/* Einzelne Oktavsprünge zurückholen: Liegt ein Ton eine Oktave über oder unter beiden Nachbarn (die selbst nah beieinander sind),
   greift die Erkennung meist daneben. Läufe in der anderen Lage bleiben. lo/hi: erlaubter Tonumfang. */
export function smoothOctaves(notes, lo, hi){
  lo = lo || 0; hi = hi || 127;
  const out = notes.map(n => Object.assign({}, n));
  for(let i = 0; i < out.length; i++){
    // Nur zwischen zwei Nachbarn: am Rand ist nicht zu entscheiden, ob ein Lauf in neuer Lage beginnt
    if(i === 0 || i === out.length - 1) continue;
    const m = out[i].midi, nb = [out[i - 1].midi, out[i + 1].midi];
    if(Math.abs(nb[0] - nb[1]) > 7) continue;
    const ref = nb.reduce((a, b) => a + b, 0) / nb.length;
    for(const s of [-12, 12]){
      const m2 = m + s;
      if(m2 < lo || m2 > hi) continue;
      if(Math.abs(m - ref) >= 9 && nb.every(v => Math.abs(m2 - v) <= 7 && Math.abs(m - v) >= 9)){ out[i].midi = m2; break; }
    }
  }
  return out;
}
/* Basslinie direkt aus dem Tonbild. Ohne Spurtrennung besser als herausgelesene Töne: Liegende und wiederholte Basstöne
   bekommen dort oft keinen Einsatz, und die Oktave wechselt ständig. Je Rasterschritt (Achtel, unter 140 BPM Sechzehntel) die stärkste Tonklasse in der tiefen Lage
   (E1 bis E3, die oberste Oktave zählt halb, dort liegen auch Gitarrentöne), mit etwas Vorzug für den Grundton des Akkords.
   Alle Töne kommen in eine feste Lage (fold, A1 bis G♯2): Die Oktave erkennt das Modell zu unsicher.
   Gleiche Töne hintereinander werden ein Ton, außer das Modell meldet einen Einsatz; spätestens nach maxLen Schlägen
   wird neu angeschlagen. Kurze Lücken (legato, in Schlägen) schließt der Ton davor.
   frames/onsets: Zeilen × 88 Tasten (Basic Pitch), a: analyseSong. Ergebnis: [{on, dur, midi}] in Vierteln ab dem ersten Takt. */
export function bassFromMap(frames, onsets, a, o){
  o = Object.assign({grid: defaultGrid(a.bpm), lo: 28, hi: 52, floor: 0.2, min: 0.06, rootBonus: 1.3, hiWeight: 0.5, onset: 0.6, lag: NOTE_LAG,
    legato: 1, fold: [33, 44], maxLen: a.bpb === 3 ? 3 : 2}, o);
  const {beats, phase} = a, g = o.grid, lo = KEY(o.lo), hi = KEY(o.hi);
  const rootOf = name => { if(!name || name === 'N.C.') return -1; const r = name.replace(/m$/, ''); const i = NAMES_S.indexOf(r); return i >= 0 ? i : NAMES_F.indexOf(r); };
  const steps = [];
  for(let s = 0; ; s++){
    const bi = phase + Math.floor(s / g), frac = (s % g) / g;
    if(bi + 1 >= beats.length) break;
    // Das Tonbild hinkt dem Raster um lag hinterher (wie in notesOnGrid)
    const P = beats[bi + 1] - beats[bi], t0 = beats[bi] + frac * P + o.lag, t1 = t0 + P / g;
    const f0 = Math.max(0, bpTimeFrame(t0)), f1 = Math.min(frames.length, Math.max(f0 + 1, bpTimeFrame(t1)));
    const v = new Float64Array(88), pc = new Float64Array(12);
    for(let f = f0; f < f1; f++) for(let k = lo; k <= hi; k++) v[k] += frames[f][k];
    for(let k = lo; k <= hi; k++){ v[k] = Math.max(0, v[k] / Math.max(1, f1 - f0) - o.floor); pc[(k + 21) % 12] += v[k] * (k + 21 >= 48 ? o.hiWeight : 1); }
    const root = rootOf(a.chords && a.chords[bi]);
    if(root >= 0) pc[root] *= o.rootBonus;
    let p = 0; for(let i = 1; i < 12; i++) if(pc[i] > pc[p]) p = i;
    if(pc[p] < o.min){ steps.push(null); continue; }
    let m = -1, mx = 0;
    if(o.fold) m = o.fold[0] + ((p - o.fold[0]) % 12 + 12) % 12;
    else {
      for(let k = lo; k <= hi; k++) if((k + 21) % 12 === p && v[k] > mx) mx = v[k];
      for(let k = lo; k <= hi; k++) if((k + 21) % 12 === p && v[k] >= 0.4 * mx){ m = k + 21; break; }
    }
    // Neuer Anschlag: ein Gipfel der Einsatzkurve dieser Tonklasse, der näher an diesem Schritt liegt als an den Nachbarn
    let hit = false;
    if(onsets){
      const u = f => { let x = 0; if(f >= 0 && f < onsets.length) for(let k = lo; k <= hi; k++) if((k + 21) % 12 === p && onsets[f][k] > x) x = onsets[f][k]; return x; };
      const h = P / g / 2;
      for(let f = Math.max(0, bpTimeFrame(t0 - h)), fz = bpTimeFrame(t0 + h); f < fz && !hit; f++){ const x = u(f); hit = x >= o.onset && x >= u(f - 1) && x > u(f + 1); }
    }
    steps.push({m, hit});
  }
  const out = [];
  let cur = null;
  steps.forEach((st, s) => {
    const on = s / g;
    if(!st){ cur = null; return; }
    if(cur && cur.midi === st.m && !st.hit && on + 1 / g - cur.on <= o.maxLen + EPS){ cur.dur += 1 / g; return; }
    cur = {on, dur: 1 / g, midi: st.m}; out.push(cur);
  });
  if(o.legato) out.forEach((n, i) => { const nx = out[i + 1]; if(nx && nx.on - (n.on + n.dur) <= o.legato + EPS) n.dur = nx.on - n.on; });
  return o.fold ? out : smoothOctaves(out, o.lo, o.hi);
}

/* ---------- Töne einer Spur „notes“ als kurzer Text ----------
   Format „n1:“ und dann je Ton „Abstand.Länge.Ton“ in Base36, getrennt durch Leerzeichen.
   Abstand = Beginn seit dem vorigen Ton, Länge, beides in 24steln einer Viertel; Ton = MIDI-Nummer. */
export const NOTES_PREFIX = 'n1:';
export function packNotes(notes){
  const a = notes.map(n => ({s: Math.max(0, Math.round(n.on * 24)), l: Math.max(1, Math.round(n.dur * 24)), m: Math.max(0, Math.min(127, Math.round(n.midi)))}))
    .sort((x, y) => x.s - y.s || x.m - y.m);
  let prev = 0;
  return NOTES_PREFIX + a.map(n => { const d = n.s - prev; prev = n.s; return d.toString(36) + '.' + n.l.toString(36) + '.' + n.m.toString(36); }).join(' ');
}
export function readNotes(str){
  const s = String(str || '');
  if(!s.startsWith(NOTES_PREFIX)) return [];
  const out = []; let at = 0;
  for(const tok of s.slice(NOTES_PREFIX.length).split(/\s+/)){
    const p = tok.split('.'); if(p.length !== 3) continue;
    const d = parseInt(p[0], 36), l = parseInt(p[1], 36), m = parseInt(p[2], 36);
    if(!(d >= 0) || !(l > 0) || !(m >= 0 && m <= 127)) continue;
    at += d; out.push({on: at / 24, dur: l / 24, midi: m});
    if(out.length >= 20000) break;
  }
  return out;
}
/* Töne (Beginn und Länge in Vierteln ab Songanfang) in Takte schneiden; über den Taktstrich gebundene Töne bekommen „tied“ */
export function notesBars(notes, ts){
  const B = ts.num * 4 / ts.den, bars = [];
  const evAt = (i, on, dur) => {
    while(bars.length <= i) bars.push({events: []});
    const b = bars[i]; let e = b.events.find(x => Math.abs(x.on - on) < EPS && Math.abs(x.dur - dur) < EPS);
    if(!e){ e = {on, dur, midi: [], tied: []}; b.events.push(e); }
    return e;
  };
  for(const n of notes){
    let on = n.on, end = n.on + n.dur, first = true, guard = 0;
    while(end - on > EPS && guard++ < 64){
      const i = Math.floor(on / B + EPS), b0 = i * B, e1 = Math.min(end, b0 + B);
      const e = evAt(i, on - b0, e1 - on);
      if(!e.midi.includes(n.midi)) e.midi.push(n.midi);
      if(!first && !e.tied.includes(n.midi)) e.tied.push(n.midi);
      first = false; on = e1;
    }
  }
  bars.forEach(b => { b.events.sort((x, y) => x.on - y.on); b.events.forEach(e => e.midi.sort((x, y) => x - y)); });
  return bars;
}
export function unpackNotes(str, ts){
  const notes = readNotes(str);
  return {notes, count: notes.length, bars: notesBars(notes, ts)};
}
