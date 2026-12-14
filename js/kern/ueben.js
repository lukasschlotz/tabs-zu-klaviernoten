/* Anhören und Üben: Abspielplan, Klavierklang-Auswahl, Abschnitte. Reiner Rechenteil ohne DOM. */
import { pedalHold } from './klaviermodus.js';
import { EPS } from './tonhoehen.js';
import { playOrder } from './wiederholungen.js';

/* ---------- Anhören und Üben ---------- */
// Zeitplan in Sekunden. o: {bpm (Viertel pro Minute), speed (1 = 100 %), from, to (Taktnummern wie im Notenbild, 0 = Anfang bzw. Ende), countIn (Takte)}.
// Ein Durchgang beginnt nach dem Einzähler (pre) und dauert len; in der Schleife wird er wiederholt.
export function playPlan(bars, o){
  const q=60/(Math.max(10, o.bpm||96)*Math.max(0.1, o.speed||1)), n=bars.length;
  let a=Math.max(1, Math.min(n, o.from||1)), b=Math.max(1, Math.min(n, o.to||n));
  if(b<a) [a,b]=[b,a];
  const order=playOrder(bars).filter(i=>i>=a-1 && i<=b-1);
  const notes=[], marks=[], last={}; let t=0;
  for(const bi of order){
    const bar=bars[bi]; marks.push({t, bi});
    for(const h of ['rh','lh']) for(const ev of bar.hands[h]) for(const m of ev.midi){
      const st=t+ev.on*q, en=t+pedalHold(bar, ev.on, ev.on+ev.dur)*q, key=h+m, pv=last[key];   // Pedal (Klavier-Modus) hält den Ton
      if((ev.tied||[]).includes(m) && pv && Math.abs(pv.en-st)<0.02){ pv.en=en; continue; }
      const nt={m, st, en, h}; notes.push(nt); last[key]=nt;
    }
    t+=bar.ts.num*4/bar.ts.den*q;
  }
  notes.sort((x,y)=>x.st-y.st || x.m-y.m);
  // Einzähler im Takt des ersten Takts; 6/8, 9/8, 12/8 in punktierten Vierteln
  const clicks=[]; let pre=0;
  if(order.length && o.countIn>0){
    const ts=bars[order[0]].ts, B=ts.num*4/ts.den, step=ts.den===8 && ts.num%3===0 && ts.num>3 ? 1.5 : 4/ts.den;
    for(let k=0;k<o.countIn;k++) for(let x=0;x<B-EPS;x+=step) clicks.push({t:(k*B+x)*q, down:x===0});
    pre=o.countIn*B*q;
  }
  return {notes, marks, clicks, pre, len:t, from:a, to:b};
}
// Welcher Takt klingt zur Zeit t (Sekunden ab Start)? -1 im Einzähler und nach dem Ende
export function planBar(plan, t, loop){
  t-=plan.pre;
  if(t<0 || !(plan.len>0)) return -1;
  if(loop) t%=plan.len; else if(t>=plan.len) return -1;
  let bi=-1; for(const mk of plan.marks){ if(mk.t<=t+1e-9) bi=mk.bi; else break; }
  return bi;
}
// Klavierklang: Stützstellen jede kleine Terz von A0 (21) bis C8 (108), dazwischen per Abspielgeschwindigkeit verstimmt
export function sampleFor(m){
  const s=Math.max(21, Math.min(108, 21+3*Math.round((m-21)/3)));
  return {name:{0:'C',3:'Ds',6:'Fs',9:'A'}[s%12]+(Math.floor(s/12)-1), rate:Math.pow(2,(m-s)/12)};
}
// Abschnitte (Intro, Chorus …) mit Taktnummern zum Üben
export function sectionRanges(bars){
  const out=[];
  bars.forEach((b,i)=>{ if(!b.label) return; if(out.length) out[out.length-1].to=i; out.push({label:b.label, from:i+1, to:bars.length}); });
  return out;
}
