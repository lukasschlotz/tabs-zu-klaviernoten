/* Wiederholungen und Volten. Reiner Rechenteil ohne DOM. */
import { lyricsFor } from './liedtext.js';

/* ---------- Wiederholungen ---------- */
export function playOrder(bars){
  const order=[]; let rs=0, pass=1, i=0, guard=0;
  while(i<bars.length && guard++<50000){
    const b=bars[i];
    if(i>0 && bars[i-1].alt && !b.alt && i!==rs){ rs=i; pass=1; }
    if(b.repStart && i!==rs){ rs=i; pass=1; }
    if(b.alt && !(b.alt & (1<<(pass-1)))){ i++; continue; }
    order.push(i);
    if(b.repEnd){ const n=Math.max(2,b.times||2); if(pass<n){ pass++; i=rs; continue; } pass=1; rs=i+1; }
    i++;
  }
  return order;
}
/* Wiederholungen ausschreiben. Liedtext mit mehreren Strophen: je Durchlauf die passende. */
export function expandBars(bars){
  const seen=new Map();
  return playOrder(bars).map(i=>{
    const pass=seen.get(i)||0, b=Object.assign({}, bars[i], {repStart:false, repEnd:false, times:0, alt:0});
    seen.set(i, pass+1);
    if(b.lyrics){ const l=lyricsFor(b, pass); if(l.length) b.lyrics=l; else delete b.lyrics; }
    return b;
  });
}
export function altNums(bits){ const a=[]; for(let k=1;k<=8;k++) if(bits & (1<<(k-1))) a.push(k); return a; }
export function altText(bits){ return altNums(bits).map(n=>n+'.').join(' '); }
