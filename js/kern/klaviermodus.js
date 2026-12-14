/* Klavier-Modus: Pedal, liegender Bass, Griffe. Reiner Rechenteil ohne DOM. */
import { bassNote } from './akkorde.js';
import { EPS } from './tonhoehen.js';
import { fillRests, insertSegment, reduceChord } from './zusammenfuehren.js';

/* ---------- Klavier-Modus ---------- */
/* Gitarren-Arpeggios klingen auf der Gitarre aus, auf dem Klavier ohne Pedal nicht. Der Klavier-Modus setzt
   Pedal, lässt links den Grundton liegen und fasst rechts auf Wunsch gebrochene Akkorde zu einem Griff zusammen.
   pm: {pedal:'chord'|'bar'|'off', lh:'root'|'octave'|'off', block:bool}. Hände mit Begleitmuster aus einer
   Akkord-Spur (bar.acc) bleiben, wie sie sind; Pedal bekommen sie trotzdem. */
export const sounding=bar=>[...bar.hands.rh, ...bar.hands.lh].filter(e=>e.midi.length);
export const inSeg=(evs,s)=>evs.filter(e=>e.on>=s.on-EPS && e.on<s.end-EPS);
export const toSegs=evs=>evs.filter(e=>e.midi.length).map(e=>({on:e.on, end:e.on+e.dur, midi:e.midi.slice(), tied:(e.tied||[]).slice()}));
export const segSpan=evs=>({on:Math.min(...evs.map(e=>e.on)), end:Math.max(...evs.map(e=>e.on+e.dur))});
/* Abschnitte gleicher Harmonie in einem Takt. Mit Akkordnamen an den Namen. Ohne Namen beginnt ein neuer
   Abschnitt nur, wenn neue Tonklassen dazukommen (Arpeggio-Töne und Wechselbass bleiben ein Akkord), und zwar
   bei einem Griff mit neuem Basston unter G3 (Akkordwechsel, Powerchord-Riff), bei einem einzelnen Basston
   tiefer als bisher oder einen Ganzton darüber (Basslauf), oder auf der Taktmitte, wenn dort der tiefste Ton
   der zweiten Hälfte angeschlagen wird. */
export function harmonySegs(bar){
  const B=bar.ts.num*4/bar.ts.den, evs=sounding(bar);
  let cuts=[0];
  if(bar.chords && bar.chords.length) cuts.push(...bar.chords.map(c=>c.on));
  else {
    const beat = bar.ts.den===8 && bar.ts.num%3===0 ? 1.5 : 4/bar.ts.den, half = B>=4-EPS ? Math.ceil(B/2-EPS) : null;
    const pcs=list=>new Set(list.flatMap(e=>e.midi.map(m=>m%12)));
    let bass=null, from=0;
    for(let t=0;t<B-EPS;t+=beat){
      const ns=inSeg(evs,{on:t, end:t+beat}); if(!ns.length) continue;
      const low=Math.min(...ns.flatMap(e=>e.midi));
      if(bass===null){ bass=low; continue; }
      const had=pcs(inSeg(evs,{on:from, end:t})), fresh=list=>[...pcs(list)].some(p=>!had.has(p));
      const newBass=m=>m<55 && m%12!==bass%12;
      let cut=ns.find(e=>e.midi.length>1 && newBass(e.midi[0]) && fresh([e]));
      if(!cut && newBass(low) && low<=bass+2 && fresh(ns)) cut=ns.find(e=>e.midi.includes(low));
      if(cut){ cuts.push(cut.on); from=cut.on; bass=cut.midi[0]; continue; }
      if(half!==null && Math.abs(t-half)<EPS){
        const rest=inSeg(evs,{on:t, end:B}), low2=Math.min(...rest.flatMap(e=>e.midi));
        if(low2%12!==bass%12 && evs.some(e=>Math.abs(e.on-t)<EPS && e.midi.includes(low2)) && fresh(rest)){ cuts.push(t); from=t; bass=low2; continue; }
      }
      if(low<bass) bass=low;
    }
  }
  cuts=[...new Set(cuts.map(c=>Math.round(c*24)))].filter(c=>c>=0 && c<Math.round(B*24)).sort((a,b)=>a-b).map(c=>c/24);
  return cuts.map((on,i)=>({on, end:i<cuts.length-1?cuts[i+1]:B}));
}
/* Ereignisse einer Hand nach Beginn ordnen und so kürzen, dass sie sich nicht überlappen */
export function noOverlap(segs){
  segs.sort((a,b)=>a.on-b.on);
  segs.forEach((g,i)=>{ if(i<segs.length-1) g.end=Math.min(g.end, segs[i+1].on); });
  return segs.filter(g=>g.end-g.on>EPS);
}
/* Linke Hand: je Abschnitt ein liegender Grundton (E2 bis D#3) oder eine Oktave (Grundton C2 bis H2) statt der
   einzelnen Bassnoten. Grundton ist der erste Basston des Abschnitts (beim Wechselbass also nicht die Quinte).
   Die übrigen Töne der linken Hand wandern in die rechte, was unter E3 liegt, eine Oktave höher.
   Tiefe Wiederholungen des Basstons entfallen. */
export function holdBass(bar, segs, mode, o){
  const B=bar.ts.num*4/bar.ts.den, lh=bar.hands.lh.filter(e=>e.midi.length);
  if(!lh.length) return;
  const all=sounding(bar), rh=toSegs(bar.hands.rh), out=[];
  for(const s of segs){
    const ns=inSeg(lh,s); if(!ns.length) continue;
    const pc=ns[0].midi[0]%12;
    const root = mode==='octave' ? 36+((pc-36)%12+12)%12 : bassNote(pc);
    const hold = mode==='octave' ? [root, root+12] : [root];
    const sp=segSpan(inSeg(all,s));
    out.push({on:sp.on, end:Math.min(s.end, sp.end), midi:hold, tied:[]});
    for(const e of ns){
      const up=[...new Set(e.midi.filter(m=>m>=52 || m%12!==pc).map(m=>{ while(m<52) m+=12; return m; }))].filter(m=>!hold.includes(m));
      if(up.length) insertSegment(rh, e.on, e.on+e.dur, up.sort((a,b)=>a-b), [], o.maxNotes, o.maxSpan);
    }
  }
  bar.hands.lh=fillRests(noOverlap(out), B);
  bar.hands.rh=fillRests(noOverlap(rh), B);
}
/* Gebrochener Akkord: mehrere Anschläge mit verschiedenen Tönen, höchstens 4 Tonklassen und nur Sprünge
   (bei 7 und mehr Anschlägen höchstens ein Tonschritt). Melodien oder derselbe Griff im Rhythmus bleiben. */
export function isBroken(ns){
  if(ns.length<2 || new Set(ns.map(e=>e.midi.join())).size<2) return false;
  const tops=ns.map(e=>e.midi[e.midi.length-1]); let steps=0;
  for(let i=1;i<tops.length;i++){ const d=Math.abs(tops[i]-tops[i-1]); if(d===1||d===2) steps++; }
  return steps*6<=tops.length-1 && new Set(ns.flatMap(e=>e.midi.map(m=>m%12))).size<=4;
}
export function blockChords(bar, segs, o){
  const B=bar.ts.num*4/bar.ts.den, rh=bar.hands.rh.filter(e=>e.midi.length);
  if(!rh.length) return;
  const all=sounding(bar), out=[];
  for(const s of segs){
    const ns=inSeg(rh,s);
    if(!isBroken(ns)){ out.push(...toSegs(ns)); continue; }
    const sp=segSpan(inSeg(all,s));
    out.push({on:sp.on, end:Math.min(s.end, sp.end), midi:reduceChord(ns.flatMap(e=>e.midi), 'rh', o.maxNotes, o.maxSpan), tied:[]});
  }
  bar.hands.rh=fillRests(noOverlap(out), B);
}
/* Pedal je Abschnitt: treten beim ersten Anschlag, heben beim nächsten Treten oder wenn der letzte Ton endet */
export function pedalSpans(bar, segs){
  const B=bar.ts.num*4/bar.ts.den, all=sounding(bar), ps=[];
  for(const s of segs){ const ns=inSeg(all,s); if(ns.length) ps.push(segSpan(ns)); }
  return ps.map((p,i)=>({on:p.on, off:Math.min(i<ps.length-1?ps[i+1].on:B, p.end, B)}));
}
export function pianoMode(bars, o, pm){
  for(const bar of bars){
    const B=bar.ts.num*4/bar.ts.den, segs=harmonySegs(bar), acc=bar.acc||{};
    if(pm.lh && pm.lh!=='off' && !acc.lh && o.split<128) holdBass(bar, segs, pm.lh, o);
    if(pm.block && !acc.rh) blockChords(bar, segs, o);
    bar.pedal = pm.pedal && pm.pedal!=='off' ? pedalSpans(bar, pm.pedal==='bar' ? [{on:0, end:B}] : segs) : [];
  }
  return bars;
}
/* Pedalzeichen je Takt: [{t, type:'start'|'change'|'stop'}]. Heben und sofort wieder treten ist ein Wechsel. */
export function pedalMarks(bars){
  const len=b=>b.ts.num*4/b.ts.den;
  return bars.map((bar,i)=>{
    const P=bar.pedal||[], out=[], pb=bars[i-1], nb=bars[i+1];
    const pl=pb && pb.pedal && pb.pedal[pb.pedal.length-1], nf=nb && nb.pedal && nb.pedal[0];
    P.forEach((p,k)=>{
      const joined = k>0 ? Math.abs(P[k-1].off-p.on)<EPS : p.on<EPS && !!pl && Math.abs(pl.off-len(pb))<EPS;
      out.push({t:p.on, type:joined?'change':'start'});
      const goesOn = k<P.length-1 ? Math.abs(P[k+1].on-p.off)<EPS : Math.abs(p.off-len(bar))<EPS && !!nf && nf.on<EPS;
      if(!goesOn) out.push({t:p.off, type:'stop'});
    });
    return out;
  });
}
/* Beim Anhören: ein Ton klingt, solange das Pedal unten ist */
export function pedalHold(bar, on, end){
  const p=(bar.pedal||[]).find(p=>on>=p.on-EPS && on<p.off-EPS);
  return p ? Math.max(end, p.off) : end;
}
export function pedalXml(marks, at, len, DIV){
  let s='';
  while(marks.length && marks[0].t<at+len-EPS){
    const m=marks.shift(), off=Math.max(0, Math.round((m.t-at)*DIV));
    s+=`<direction placement="below"><direction-type><pedal type="${m.type}" line="yes"${m.type==='start'?' sign="yes"':''}/></direction-type>${off?`<offset>${off}</offset>`:''}<staff>2</staff></direction>\n`;
  }
  return s;
}
