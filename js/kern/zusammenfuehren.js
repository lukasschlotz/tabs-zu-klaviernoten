/* Spuren nach Priorität zum Klaviersatz zusammenführen. Reiner Rechenteil ohne DOM. */
import { EPS } from './tonhoehen.js';

/* ---------- Spuren zusammenführen ---------- */
export function span(ms){ return ms.length ? ms[ms.length-1]-ms[0] : 0; }
export function reduceChord(ms, hand, maxN, maxSpan){
  const a=[...new Set(ms)].sort((x,y)=>x-y);
  if(a.length<=maxN && span(a)<=maxSpan) return a;
  const out=[];
  if(hand==='rh'){ const top=a[a.length-1]; for(let i=a.length-1;i>=0 && out.length<maxN;i--) if(top-a[i]<=maxSpan) out.unshift(a[i]); }
  else { const bot=a[0]; for(let i=0;i<a.length && out.length<maxN;i++) if(a[i]-bot<=maxSpan) out.push(a[i]); }
  return out;
}
export function insertSegment(segs, on, end, ms, tied, maxN, maxSpan){
  const same=segs.find(g=>Math.abs(g.on-on)<EPS);
  if(same){
    for(const m of ms){
      if(same.midi.includes(m)) continue;
      const test=[...same.midi, m].sort((x,y)=>x-y);
      if(test.length<=maxN && span(test)<=maxSpan){ same.midi=test; if(tied.includes(m)) same.tied.push(m); }
    }
    return;
  }
  if(segs.some(g=>g.on<on-EPS && g.end>on+EPS)) return;
  const next=segs.filter(g=>g.on>on+EPS).reduce((a,g)=>Math.min(a,g.on), Infinity);
  const e=Math.min(end, next);
  if(e-on<EPS) return;
  segs.push({on, end:e, midi:ms.slice(), tied:tied.filter(m=>ms.includes(m))});
}
/* Pausen so aufteilen, wie man sie schreibt: auf der Zählzeit ganze, halbe, Viertel; dazwischen bis zur nächsten Zählzeit */
export function restParts(a, b, B){
  const out=[]; let guard=0;
  while(b-a>0.06 && guard++<64){
    const rem=b-a, A=Math.round(a*24), Z=Math.round(b*24), nb=(Math.floor(A/24)+1)*24; let v=null;
    if(A%3!==0 || (Z%3!==0 && Z<=nb)){
      // Triolen-Bereich bis zur nächsten Zählzeit: Achtel- bzw. Sechzehnteltriolen-Pausen
      const lim=Math.min(Z,nb)-A, u=[8,4].find(x=>x<=lim && A%x===0) || [8,4].find(x=>x<=lim);
      if(u){ out.push({midi:[], tied:[], on:a, dur:u/24}); a=(A+u)/24; continue; }
    }
    if(Math.abs(a-Math.round(a))<EPS){
      v=[4,3,2,1].find(x=>x<=rem+EPS && (x===4 ? a<EPS : x===3 ? a<EPS && Math.abs(B-3)<EPS : x===2 ? Math.round(a)%2===0 : true));
    } else {
      const lim=Math.min(rem, Math.ceil(a-EPS)-a);
      v=[0.5,0.25,0.125].find(x=>x<=lim+EPS && Math.abs(a/x-Math.round(a/x))<EPS);
    }
    if(!v) v=[0.5,0.25,0.125].find(x=>x<=rem+EPS) || rem;
    out.push({midi:[], tied:[], on:a, dur:v}); a+=v;
  }
  return out;
}
export function fillRests(segs, B){
  segs.sort((x,y)=>x.on-y.on);
  const out=[]; let t=0;
  for(const g of segs){
    if(g.on>=B-EPS) break;
    if(g.on>t+EPS) out.push(...restParts(t,g.on,B));
    const end=Math.min(g.end,B);
    out.push({midi:g.midi.sort((x,y)=>x-y), tied:g.tied, on:g.on, dur:end-g.on});
    t=end;
  }
  if(t<B-EPS) out.push(...restParts(t,B,B));
  return out;
}
export function mergeTracks(list, o){
  const nBars=Math.max(0, ...list.map(t=>t.bars.length+t.offset));
  const out=[]; let inN=0, outN=0;
  for(let i=0;i<nBars;i++){
    const hands={rh:[], lh:[]}; let ts=null, label=null, chords=null, rep=null, lyrics=null;
    const acc={}; // Hände mit Begleitmuster aus Akkord-Spuren (für den Klavier-Modus)
    for(const t of list){
      const b=t.bars[i-t.offset]; if(!b) continue;
      if(!ts && b.ts) ts=b.ts;
      if(!label && b.label) label=b.label;
      if(!chords && b.chords && b.chords.length) chords=b.chords;
      if(!lyrics && b.lyrics && b.lyrics.length) lyrics=b.lyrics;
      if(!rep && (b.repStart||b.repEnd||b.alt)) rep=b;
    }
    ts=ts||o.ts; const B=ts.num*4/ts.den;
    for(const t of list){
      const b=t.bars[i-t.offset]; if(!b || t.role==='none') continue;   // „Nur Text“: Liedtext und Akkordnamen, keine Töne
      for(const ev of b.events){
        if(ev.on>=B-EPS) continue;
        const ms=ev.midi.map(m=>m+o.transpose), td=(ev.tied||[]).map(m=>m+o.transpose);
        inN+=ms.length;
        let parts;
        if(t.role==='rh') parts={rh:ms, lh:[]};
        else if(t.role==='lh') parts={rh:[], lh:ms};
        else if(ev.hand) parts=ev.hand==='lh' ? {rh:[], lh:ms} : {rh:ms, lh:[]};
        else if(ms.length===1 && t._last && o.split>0 && o.split<128 && (t._last==='lh' ? ms[0]<o.split+5 : ms[0]>=o.split-5)) parts=t._last==='lh' ? {rh:[], lh:ms} : {rh:ms, lh:[]};
        else parts={rh:ms.filter(m=>m>=o.split), lh:ms.filter(m=>m<o.split)};
        if(ms.length===1) t._last=parts.rh.length?'rh':'lh';
        for(const h of ['rh','lh']){
          if(!parts[h].length) continue;
          if(ev.hand) acc[h]=true;
          insertSegment(hands[h], ev.on, Math.min(B, ev.on+ev.dur), reduceChord(parts[h], h, o.maxNotes, o.maxSpan), td, o.maxNotes, o.maxSpan);
        }
      }
    }
    const bar={ts, label, chords:(chords||[]).filter(c=>c.on<B-EPS), repStart:!!(rep&&rep.repStart), repEnd:!!(rep&&rep.repEnd), times:rep?(rep.times||0):0, alt:rep?(rep.alt||0):0,
      hands:{rh:fillRests(hands.rh,B), lh:fillRests(hands.lh,B)}};
    outN+=bar.hands.rh.reduce((a,e)=>a+e.midi.length,0)+bar.hands.lh.reduce((a,e)=>a+e.midi.length,0);
    if(acc.rh||acc.lh) bar.acc=acc;
    const ly=(lyrics||[]).filter(l=>l.on<B-EPS); if(ly.length) bar.lyrics=ly;
    out.push(bar);
  }
  return {bars:out, inN, outN};
}
