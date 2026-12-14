/* Notenwerte und Triolen. Reiner Rechenteil ohne DOM. */
/* ---------- Notenwerte ---------- */
/* Gerechnet wird in 24steln einer Viertel: Achtel = 12, Achteltriole = 8, Sechzehnteltriole = 4, Zweiunddreißigstel = 3.
   Einträge: [Länge in Vierteln, Notenwert, Punkte, Triole] */
export const DUR=[[4,'w',0],[3,'h',1],[2,'h',0],[1.5,'q',1],[1,'q',0],[0.75,'8',1],[0.5,'8',0],[0.375,'16',1],[0.25,'16',0],[0.125,'32',0]];
export const TRIP={16:[2/3,'q',0,1], 8:[1/3,'8',0,1], 4:[1/6,'16',0,1]};
export function splitDur(d, on){
  let r=Math.round(d*24);
  const at=Math.round((on||0)*24);
  // Was nicht durch 3 teilbar ist, braucht einen Triolenwert
  const tu = r%3===1 ? (r>=16 ? 16 : 4) : r%3===2 ? (r>=8 ? 8 : 4) : 0;
  r-=tu;
  const bin=[];
  while(r>=3){ const p=DUR.find(x=>Math.round(x[0]*24)<=r); bin.push(p); r-=Math.round(p[0]*24); }
  const out = !tu ? bin : at%3!==0 ? [TRIP[tu], ...bin] : [...bin, TRIP[tu]];
  if(!out.length) out.push(DUR[DUR.length-1]);
  return out;
}
/* Triolen zu Klammern gruppieren. items: [{trip, u}] (u in 24steln). Rückgabe je Eintrag: 1 = Beginn, 2 = Ende, 3 = beides */
export function tupletMarks(items){
  const marks=items.map(()=>0); let cur=[], sum=0;
  const close=()=>{ if(cur.length){ marks[cur[0]]|=1; marks[cur[cur.length-1]]|=2; } cur=[]; sum=0; };
  items.forEach((it,i)=>{
    if(!it.trip){ close(); return; }
    cur.push(i); sum+=it.u;
    if(sum===24 || sum===48 || (sum===12 && cur.every(j=>items[j].u===4))) close();
  });
  close();
  return marks;
}
