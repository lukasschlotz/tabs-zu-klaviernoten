/* Guitar Pro / MusicXML über alphaTab. Reiner Rechenteil ohne DOM. */
import { EPS } from './tonhoehen.js';

/* ---------- Guitar Pro / MusicXML über alphaTab ---------- */
export function readGp(bytes, AT){
  AT=AT||alphaTab;
  const settings=new AT.Settings();
  const score=AT.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
  const res={title:(score.title||'').trim(), tempo:score.tempo||0, tracks:[]};
  score.tracks.forEach((tr,ti)=>{
    const st=tr.staves && tr.staves[0];
    if(!st || st.isPercussion) return;
    let total=0;
    const bars=st.bars.map((bar,bi)=>{
      const mb=score.masterBars[bi];
      const num=mb.timeSignatureNumerator, den=mb.timeSignatureDenominator, B=num*4/den;
      const map=new Map();
      for(const v of bar.voices) for(const bt of v.beats){
        if(bt.graceType || bt.isRest || !bt.notes || !bt.notes.length) continue;
        const on=Math.round(bt.displayStart/40)/24; // 960 Ticks je Viertel, Raster 1/24 für Triolen
        if(on>=B-EPS) continue;
        const dur=Math.max(0.125, Math.round(bt.displayDuration/40)/24);
        let e=map.get(on); if(!e){ e={on, dur, midi:[], tied:[]}; map.set(on,e); } else e.dur=Math.max(e.dur,dur);
        for(const nt of bt.notes){
          if(nt.isDead) continue;
          const m=nt.realValue; if(!(m>0)) continue;
          if(!e.midi.includes(m)) e.midi.push(m);
          if(nt.isTieDestination && !e.tied.includes(m)) e.tied.push(m);
        }
        try{ const ch=bt.chord; if(ch && ch.name && !e.chord) e.chord=ch.name; }catch(err){}
        if(bt.lyrics) Array.from(bt.lyrics).forEach((x,v)=>{ const text=String(x||'').trim(); if(text && !(e.lyr||(e.lyr=[])).some(l=>l.v===v)) e.lyr.push({v, text}); });
      }
      const evs=[...map.values()].filter(e=>e.midi.length).sort((a,b)=>a.on-b.on);
      evs.forEach((e,i)=>{ const nx=i<evs.length-1?evs[i+1].on:B; e.dur=Math.max(0.125,Math.min(e.dur, nx-e.on, B-e.on)); e.midi.sort((a,b)=>a-b); total+=e.midi.length; });
      const sec=mb.section;
      const out={events:evs, ts:{num,den}, label: sec ? ((sec.text||sec.marker||'').trim()||null) : null,
        chords:evs.filter(e=>e.chord).map(e=>({on:e.on, text:e.chord})),
        repStart:!!mb.isRepeatStart, repEnd:mb.repeatCount>0, times:mb.repeatCount||0, alt:mb.alternateEndings||0};
      const lyr=evs.flatMap(e=>(e.lyr||[]).map(l=>l.v ? {on:e.on, text:l.text, v:l.v} : {on:e.on, text:l.text}));
      evs.forEach(e=>{ delete e.lyr; });
      if(lyr.length) out.lyrics=lyr;
      return out;
    });
    if(!total) return;
    let tun=[]; try{ tun=Array.from(st.tuning||[]).reverse(); }catch(err){}
    res.tracks.push({name:(tr.name||'').trim()||`Spur ${ti+1}`, bars, tuning:tun, capo:st.capo||0, notes:total, lyrics:bars.some(b=>b.lyrics)});
  });
  return res;
}
