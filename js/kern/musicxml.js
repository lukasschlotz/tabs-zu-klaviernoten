/* MusicXML. Reiner Rechenteil ohne DOM. */
import { pedalMarks, pedalXml } from './klaviermodus.js';
import { splitDur, tupletMarks } from './notenwerte.js';
import { spell } from './tonhoehen.js';
import { altNums, altText } from './wiederholungen.js';
import { syllables } from './liedtext.js';

/* ---------- MusicXML ---------- */
export const XTYPE={w:'whole',h:'half',q:'quarter','8':'eighth','16':'16th','32':'32nd'};
export const xmlEsc=s=>String(s).replace(/[<&>"]/g,c=>({'<':'&lt;','&':'&amp;','>':'&gt;','"':'&quot;'}[c]));
export function buildMusicXML(S, title){
  const {bars, fifths, o}=S; const DIV=24;
  const PM=pedalMarks(bars);
  const LY=lyricTargets(bars, o);
  let x='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="3.1">\n';
  if(title) x+=`<work><work-title>${xmlEsc(title)}</work-title></work>\n`;
  x+='<part-list><score-part id="P1"><part-name>Klavier</part-name></score-part></part-list>\n<part id="P1">\n';
  bars.forEach((bar,bi)=>{
    const B=bar.ts.num*4/bar.ts.den, pb=bars[bi-1], nb=bars[bi+1];
    const time=`<time><beats>${bar.ts.num}</beats><beat-type>${bar.ts.den}</beat-type></time>`;
    x+=`<measure number="${bi+1}">\n`;
    if(bi===0) x+=`<attributes><divisions>${DIV}</divisions><key><fifths>${fifths}</fifths></key>${time}<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>\n`;
    else if(pb.ts.num!==bar.ts.num || pb.ts.den!==bar.ts.den) x+=`<attributes>${time}</attributes>\n`;
    const altStart=bar.alt && (!pb || pb.alt!==bar.alt), altStop=bar.alt && (!nb || nb.alt!==bar.alt);
    if(bar.repStart || altStart) x+=`<barline location="left">${bar.repStart?'<bar-style>heavy-light</bar-style>':''}${altStart?`<ending number="${altNums(bar.alt).join(',')}" type="start">${altText(bar.alt)}</ending>`:''}${bar.repStart?'<repeat direction="forward"/>':''}</barline>\n`;
    if(o.sections && bar.label) x+=`<direction placement="above"><direction-type><rehearsal>${xmlEsc(bar.label)}</rehearsal></direction-type><staff>1</staff></direction>\n`;
    if(o.chords) bar.chords.forEach(c=>{ x+=`<direction placement="above"><direction-type><words>${xmlEsc(c.text)}</words></direction-type>${c.on>0?`<offset>${Math.round(c.on*DIV)}</offset>`:''}<staff>1</staff></direction>\n`; });
    [1,2].forEach(staff=>{
      if(staff===2) x+=`<backup><duration>${Math.round(B*DIV)}</duration></backup>\n`;
      const items=[];
      bar.hands[staff===1?'rh':'lh'].forEach(ev=>{ const parts=splitDur(ev.dur, ev.on); parts.forEach((p,pi)=>items.push({ev, p, pi, n:parts.length})); });
      const marks=tupletMarks(items.map(it=>({trip:!!it.p[3], u:Math.round(it.p[0]*24)})));
      const pq=staff===2 ? PM[bi].slice() : []; let at=0;
      items.forEach(({ev, p:[v,code,dots,trip], pi, n},ii)=>{
        if(pq.length) x+=pedalXml(pq, at, v, DIV); at+=v;
        const d=Math.round(v*DIV), dot=dots?'<dot/>':'', mk=marks[ii];
        const tm=trip?'<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>':'';
        const tup=(mk&1?'<tuplet type="start"/>':'')+(mk&2?'<tuplet type="stop"/>':'');
        const ly=pi===0 ? lyricXml(LY.get(ev)) : '';
        if(!ev.midi.length){ x+=`<note><rest/><duration>${d}</duration><voice>${staff}</voice><type>${XTYPE[code]}</type>${dot}${tm}<staff>${staff}</staff>${tup?`<notations>${tup}</notations>`:''}${ly}</note>\n`; return; }
        ev.midi.forEach((m,mi)=>{
          const sp=spell(m,fifths), tS=pi<n-1, tE=pi>0 || ev.tied.includes(m), tp=mi?'':tup;
          const nt=(tE?'<tied type="stop"/>':'')+(tS?'<tied type="start"/>':'')+tp;
          x+=`<note>${mi?'<chord/>':''}<pitch><step>${sp.step}</step>${sp.alter?`<alter>${sp.alter}</alter>`:''}<octave>${sp.oct}</octave></pitch><duration>${d}</duration>${tE?'<tie type="stop"/>':''}${tS?'<tie type="start"/>':''}<voice>${staff}</voice><type>${XTYPE[code]}</type>${dot}${tm}<staff>${staff}</staff>${nt?`<notations>${nt}</notations>`:''}${mi?'':ly}</note>\n`;
        });
      });
      if(pq.length) x+=pedalXml(pq, at, Infinity, DIV);
    });
    const end=bi===bars.length-1;
    if(bar.repEnd || altStop || end) x+=`<barline location="right">${bar.repEnd||end?'<bar-style>light-heavy</bar-style>':''}${altStop?`<ending number="${altNums(bar.alt).join(',')}" type="${bar.repEnd?'stop':'discontinue'}"/>`:''}${bar.repEnd?`<repeat direction="backward"${bar.times>2?` times="${bar.times}"`:''}/>`:''}</barline>\n`;
    x+='</measure>\n';
  });
  return x+'</part>\n</score-partwise>\n';
}
/* Liedtext an Noten hängen: bevorzugt an eine Note der linken Hand, die genau dort beginnt (der Text steht unter dem System),
   sonst rechts, sonst an eine Pause dort, sonst an die Note, die gerade klingt. Silbenart in Spielreihenfolge. */
function lyricTargets(bars, o){
  const map=new Map();
  if(o && o.lyrics===false) return map;
  const all=[];
  bars.forEach(bar=>{
    const L=(bar.lyrics||[]).slice().sort((a,b)=>a.on-b.on || (a.v||0)-(b.v||0));
    L.forEach(l=>{
      const at=(h,f)=>bar.hands[h].find(e=>f(e) && Math.abs(e.on-l.on)<1e-6);
      const cover=h=>bar.hands[h].find(e=>e.on<=l.on+1e-6 && l.on<e.on+e.dur-1e-6);
      const ev=at('lh',e=>e.midi.length) || at('rh',e=>e.midi.length) || at('lh',()=>true) || at('rh',()=>true) || cover('lh') || cover('rh');
      if(!ev) return;
      const it={ev, v:l.v||0, text:l.text}; all.push(it);
    });
  });
  syllables(all).forEach((s,i)=>{ const it=all[i]; const list=map.get(it.ev) || []; const same=list.find(x=>x.v===it.v);
    if(same){ same.text+=' '+s.text; same.syl=same.syl==='begin'||same.syl==='middle' ? same.syl : s.syl; }
    else list.push({v:it.v, text:s.text, syl:s.syl});
    map.set(it.ev, list); });
  return map;
}
function lyricXml(list){
  return (list||[]).map(l=>`<lyric number="${l.v+1}" placement="below"><syllabic>${l.syl}</syllabic><text>${xmlEsc(l.text)}</text></lyric>`).join('');
}
