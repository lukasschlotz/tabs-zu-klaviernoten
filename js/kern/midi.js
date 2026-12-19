/* MIDI (Standard-MIDI-Datei Typ 1). Reiner Rechenteil ohne DOM. */
import { playOrder } from './wiederholungen.js';
import { lyricsFor } from './liedtext.js';

/* ---------- MIDI (Standard-MIDI-Datei Typ 1) ---------- */
/* Spur 1: Titel, Tempo, Taktart, Tonart, Abschnitte als Marker. Spur 2: rechte Hand (Kanal 1), Spur 3: linke Hand (Kanal 2).
   960 Ticks je Viertel, also 40 je 24stel: Triolen gehen genau auf. Wiederholungen werden ausgeschrieben, Haltebögen zusammengezogen. */
export const PPQ=960;
export function midiVlq(n){ const a=[n&0x7f]; while((n>>>=7)>0) a.unshift((n&0x7f)|0x80); return a; }
export function midiText(type, s){
  const b=[...String(s||'').replace(/[äöüÄÖÜß]/g,c=>({'ä':'ae','ö':'oe','ü':'ue','Ä':'Ae','Ö':'Oe','Ü':'Ue','ß':'ss'}[c])).normalize('NFD').replace(/[^\x20-\x7e]/g,'')].map(c=>c.charCodeAt(0));
  return [0xff, type, ...midiVlq(b.length), ...b];
}
export function midiTrack(evs, end){
  evs.sort((a,b)=>a.t-b.t || a.k-b.k); // gleicher Zeitpunkt: Meta, dann Note-Off, dann Note-On
  const out=[]; let p=0;
  for(const e of evs){ out.push(...midiVlq(e.t-p), ...e.d); p=e.t; }
  out.push(...midiVlq(Math.max(0,end-p)), 0xff, 0x2f, 0);
  const n=out.length;
  return [0x4d,0x54,0x72,0x6b, n>>>24&255, n>>>16&255, n>>>8&255, n&255, ...out];
}
export function buildMidi(S, title, bpm){
  const {bars, fifths, o}=S, T=q=>Math.round(q*PPQ);
  const tempo=Math.round(60000000/Math.max(30, Math.min(300, +bpm||96)));
  const meta=[{t:0, k:0, d:midiText(0x03, title||'Klaviernoten')}, {t:0, k:0, d:[0xff,0x51,3, tempo>>>16&255, tempo>>>8&255, tempo&255]},
    {t:0, k:0, d:[0xff,0x59,2, (fifths||0)&255, 0]}];
  const hands={rh:[], lh:[]}, last={};
  let t=0, pts=null; const pass=new Map();
  for(const bi of playOrder(bars)){
    const bar=bars[bi], ts=bar.ts, n=pass.get(bi)||0; pass.set(bi, n+1);
    if(!pts || pts.num!==ts.num || pts.den!==ts.den){
      const click=ts.den===8 && ts.num%3===0 && ts.num>3 ? 36 : Math.round(96/ts.den);
      meta.push({t:T(t), k:0, d:[0xff,0x58,4, ts.num, Math.round(Math.log2(ts.den)), click, 8]}); pts=ts;
    }
    if(bar.label && (!o || o.sections!==false)) meta.push({t:T(t), k:0, d:midiText(0x06, bar.label)});
    if(!o || o.lyrics!==false) lyricsFor(bar, n).filter(l=>!l.v).forEach(l=>meta.push({t:T(t+l.on), k:0, d:midiText(0x05, /-$/.test(l.text) ? l.text.replace(/-+$/,'') : l.text+' ')}));
    for(const h of ['rh','lh']) for(const ev of bar.hands[h]) for(const m of ev.midi){
      const st=T(t+ev.on), en=Math.max(st+1, T(t+ev.on+ev.dur)), pv=last[h+m];
      if(ev.tied.includes(m) && pv && pv.en===st){ pv.en=en; continue; }
      const n={m:Math.max(0,Math.min(127,m)), st, en}; hands[h].push(n); last[h+m]=n;
    }
    t+=ts.num*4/ts.den;
  }
  const end=T(t);
  const chunks=[midiTrack(meta, end)];
  [['rh',0,'Rechte Hand'],['lh',1,'Linke Hand']].forEach(([h,ch,name])=>{
    const evs=[{t:0, k:0, d:midiText(0x03, name)}, {t:0, k:0, d:[0xc0|ch, 0]}];
    for(const n of hands[h]){ evs.push({t:n.st, k:2, d:[0x90|ch, n.m, 80]}, {t:n.en, k:1, d:[0x80|ch, n.m, 64]}); }
    chunks.push(midiTrack(evs, end));
  });
  const head=[0x4d,0x54,0x68,0x64, 0,0,0,6, 0,1, 0,chunks.length, PPQ>>>8, PPQ&255];
  const res=new Uint8Array(head.length+chunks.reduce((a,c)=>a+c.length,0));
  let p=0; for(const c of [head, ...chunks]){ res.set(c, p); p+=c.length; }
  return res;
}
