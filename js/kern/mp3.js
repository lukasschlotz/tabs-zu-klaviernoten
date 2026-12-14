/* MP3 → Akkorde und Basslinie. Reiner Rechenteil ohne DOM, läuft im Worker und in den Tests. */
import { EPS } from './tonhoehen.js';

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
