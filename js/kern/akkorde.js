/* Akkord-Sheets: Akkordnamen → Klavierbegleitung. Reiner Rechenteil ohne DOM. */
import { CHORD_TOK, cleanText, repTimes, sectionOf, transposeChord } from './texttab.js';
import { EPS, PC, REF, detectKey } from './tonhoehen.js';

/* ---------- Akkord-Sheets: Akkordnamen → Klavierbegleitung ---------- */
/* Akkordsymbol → Grundton, Bass und Intervalle über dem Grundton. Wer H schreibt, meint mit B das Bb. */
export function chordTones(text){
  const m=/^([A-H])(#|b)?(.*?)(?:\/([A-H])(#|b)?)?$/.exec(String(text||'').trim());
  if(!m) return null;
  const german = m[1]==='H' || m[4]==='H';
  const pcOf=(L,a)=>(((L==='B'&&german?10:PC[L])+(a==='#'?1:a==='b'?-1:0))%12+12)%12;
  const q=m[3].replace(/[()\s]/g,'');
  if(q && !/^(maj|min|mi|m|M|dim|aug|sus|add|°|ø|Δ|j|o|\+|-|\d)/.test(q)) return null;
  let third=4, fifth=7; const ext=new Set();
  const dim=/^(dim|°|o)/.test(q);
  if(/^(m(?!aj)|min|mi|-)/.test(q)) third=3;
  if(dim){ third=3; fifth=6; if(/7/.test(q)) ext.add(9); }
  if(/ø|m7b5|m7-5|mi7b5/.test(q)){ third=3; fifth=6; ext.add(10); }
  if(/aug|^\+|#5|\+5/.test(q)) fifth=8;
  if(/(^|7)b5|(^|7)-5/.test(q)) fifth=6;
  if(/sus2|^2$/.test(q)) third=2; else if(/sus|^4$/.test(q)) third=5;
  if(q==='5') third=null;
  const majSev=/(maj|M|Δ|j)(7|9|11|13)|Δ/.test(q);
  if(majSev) ext.add(11); else if(!dim && !/6|add/.test(q) && /7|9|11|13/.test(q)) ext.add(10);
  if(/6/.test(q)) ext.add(9);
  if(/b9/.test(q)) ext.add(13); else if(/#9/.test(q)) ext.add(15); else if(/9/.test(q)) ext.add(14);
  if(/add2/.test(q)) ext.add(2);
  if(/add4/.test(q)) ext.add(5);
  if(/#11/.test(q)) ext.add(18); else if(/11/.test(q)) ext.add(17);
  if(/13/.test(q)) ext.add(21);
  const root=pcOf(m[1],m[2]);
  return {root, bass: m[4] ? pcOf(m[4],m[5]) : root, third, fifth, ext:[...ext].sort((a,b)=>a-b), power:third===null};
}
/* Rechte Hand: Akkordtöne eng gesetzt, möglichst nah am vorigen Griff. Zu viele Töne: erst die reine Quinte,
   dann den Grundton (den spielt die linke Hand) weglassen. */
export function voiceChord(ct, prev, maxN){
  maxN=Math.max(3, maxN||4);
  if(ct.power){
    const opts=[]; for(let r=52;r<=67;r++) if(r%12===ct.root) opts.push([r, r+7, r+12]);
    return pickVoicing(opts, prev);
  }
  const want=[ct.third, ...ct.ext.filter(e=>e!==2&&e!==5), ct.fifth!==7?ct.fifth:null, ...ct.ext.filter(e=>e===2||e===5), 0, ct.fifth===7?7:null].filter(v=>v!==null);
  let iv=[...new Set(want.map(i=>i%12))];
  if(iv.length>maxN) iv=iv.slice(0,maxN);
  const pcs=[...new Set(iv.map(i=>(ct.root+i)%12))];
  const opts=[];
  for(const start of pcs) for(let lo=52;lo<=70;lo++){
    if(lo%12!==start) continue;
    const notes=[lo, ...pcs.filter(pc=>pc!==start).map(pc=>lo+((pc-lo)%12+12)%12).sort((a,b)=>a-b)];
    if(notes[notes.length-1]<=79) opts.push(notes);
  }
  return pickVoicing(opts, prev);
}
export function pickVoicing(opts, prev){
  const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
  let best=null, bs=Infinity;
  for(const v of opts){
    let s = prev && prev.length ? (prev.length===v.length ? v.reduce((a,n,i)=>a+Math.abs(n-prev[i]),0) : Math.abs(avg(v)-avg(prev))*v.length) : Math.abs(avg(v)-65)*v.length;
    if(v[0]<57) s+=(57-v[0])*4;
    if(v[v.length-1]>76) s+=(v[v.length-1]-76)*3;
    if(s<bs){ bs=s; best=v; }
  }
  return best||[];
}
export function bassNote(pc, prev){
  let best=null;
  // Bass zwischen E2 und D#3: wenig Hilfslinien im Bassschlüssel
  for(let b=40;b<=51;b++) if(b%12===pc && (best===null || Math.abs(b-(prev||45))<Math.abs(best-(prev||45)))) best=b;
  return best;
}
export const PATTERNS=[['hold','Liegende Akkorde'],['beats','Schläge (Viertel, im 3/4 Walzer)'],['eighths','Achtel (Pop/Rock)'],['arp','Gebrochen (Ballade)']];
/* Eine Takt-Begleitung. segs: [{on, len, ct}] innerhalb des Takts. st: Stimmführung über Takte hinweg. */
export function accompBar(segs, B, ts, pattern, st, maxN){
  const evs=[], compound = ts.den===8 && ts.num%3===0, beat = compound ? 1.5 : 1;
  const add=(on,dur,midi,hand)=>{ if(dur>EPS && midi.length) evs.push({on, dur, midi:midi.slice().sort((a,b)=>a-b), tied:[], hand}); };
  const steps=(on,len,step)=>{ const out=[]; for(let t=on;t<on+len-EPS;t+=step) out.push([t, Math.min(step, on+len-t)]); return out; };
  for(const sg of segs){
    const rh=voiceChord(sg.ct, st.rh, maxN); st.rh=rh;
    const b=bassNote(sg.ct.bass, st.bass); st.bass=b;
    const fifthUp = b+7<=55 ? b+7 : b-5;
    const waltz = !compound && Math.abs(B-3)<EPS;
    if(pattern==='hold'){
      add(sg.on, sg.len, sg.len>=2-EPS ? [b, b+12] : [b], 'lh'); add(sg.on, sg.len, rh, 'rh');
    } else if(pattern==='eighths'){
      steps(sg.on, sg.len, 0.5).forEach(([t,d])=>add(t, d, rh, 'rh'));
      steps(sg.on, sg.len, beat).forEach(([t,d])=>add(t, d, [b], 'lh'));
    } else if(pattern==='arp'){
      const third=b+12+(sg.ct.third===null?7:sg.ct.third);
      const fig = compound ? [b, b+7, b+12, third, b+12, b+7] : [b, b+7, b+12, b+7];
      steps(sg.on, sg.len, 0.5).forEach(([t,d],i)=>add(t, d, [fig[i%fig.length]], 'lh'));
      add(sg.on, sg.len, rh, 'rh');
    } else { // beats
      if(waltz){
        steps(sg.on, sg.len, 1).forEach(([t,d])=>{ if(Math.abs(t-Math.round(t/3)*3)<EPS) add(t, d, [b], 'lh'); else add(t, d, rh, 'rh'); });
      } else {
        steps(sg.on, sg.len, beat).forEach(([t,d])=>add(t, d, rh, 'rh'));
        steps(sg.on, sg.len, 2*beat).forEach(([t,d],i)=>add(t, d, [i%2 ? fifthUp : b], 'lh'));
      }
    }
  }
  return evs;
}
/* Zeilen eines Akkord-Sheets lesen: Akkorde über dem Liedtext, Taktschreibweise | Am | F G |,
   Schlag-Striche Am / / /, Abschnitte und Wiederholungen (x2). */
export const BAR_TOK=/^(%|\.+|\/+|-+|x?\d+x?|\(x?\d+x?\)|N\.?C\.?)$/i;
export function parseChordSheet(raw){
  const rows=[]; let label=null, count=0;
  const lines=cleanText(raw).split('\n');
  for(let line of lines){
    if(!line.trim()) continue;
    const sec=sectionOf(line); if(sec){ label=sec; continue; }
    const pre=/^\s*\[?([^:\[\]|]{2,24})\]?\s*:\s+(.+)$/.exec(line);
    if(pre && sectionOf(pre[1])){ label=sectionOf(pre[1]); line=pre[2]; }
    else if(pre) continue;
    const times=repTimes(line);
    let row=null;
    if(line.includes('|')){
      const cells=line.split('|').map(c=>c.replace(/^:|:$/g,'').trim());
      const bars=[]; let okLine=true, any=false;
      cells.forEach((c,ci)=>{
        if(!c) return;
        const toks=c.split(/\s+/);
        if(toks.every(tk=>/^(x?\d+x?|\(x?\d+x?\))$/i.test(tk)) && ci>=cells.length-2) return;
        const items=[];
        for(const tk of toks){
          if(CHORD_TOK.test(tk)){ items.push({text:tk.replace(/^\(|\)$|\*$/g,''), beats:1}); any=true; }
          else if(tk==='%') items.push({repeat:true});
          else if(BAR_TOK.test(tk)){ if(/^[\/.]+$/.test(tk) && items.length) items[items.length-1].beats+=tk.length; else if(/^[\/.\-]+$/.test(tk) && !items.length) items.push({hold:true}); }
          else { okLine=false; break; }
        }
        bars.push(items);
      });
      if(okLine && any && bars.length) row={kind:'bars', bars, times};
    }
    if(!row){
      const toks=line.trim().split(/\s+/), items=[]; let slashes=false, ok=true;
      for(const tk of toks){
        if(CHORD_TOK.test(tk)) items.push({text:tk.replace(/^\(|\)$|\*$/g,''), beats:1});
        else if(/^[\/.]+$/.test(tk) && items.length){ items[items.length-1].beats+=tk.length; slashes=true; }
        else if(BAR_TOK.test(tk) || /^[-–]+$/.test(tk)) continue;
        else { ok=false; break; }
      }
      if(ok && items.length) row={kind:'line', items, slashes, times};
    }
    if(!row) continue;
    row.label=label; label=null;
    count+= row.kind==='bars' ? row.bars.reduce((a,b)=>a+b.filter(i=>i.text).length,0) : row.items.length;
    rows.push(row);
  }
  return {rows, count};
}
/* Sheet → Takte mit Begleitung. g: {len (Takte je Akkord), pattern, shift (Capo/Stimmung), octave, role, maxN} */
export function chordBars(sheet, o, g){
  const B=o.B, bars=[], st={rh:null, bass:null}; let unknown=0, last=null;
  const segBars=[];
  for(const row of sheet.rows){
    const first=segBars.length;
    if(row.kind==='bars'){
      for(const items of row.bars){
        let list=items;
        if(items.length===1 && items[0].repeat) list=(segBars[segBars.length-1]||{list:[]}).list.map(x=>Object.assign({},x,{cont:false}));
        else if(items.length===1 && items[0].hold) list=last ? [{text:last, beats:1, cont:true}] : [];
        list=list.filter(x=>x.text);
        const tot=list.reduce((a,x)=>a+x.beats,0)||1;
        let t=0; const segs=list.map(x=>{ const s={on:t*B/tot, len:x.beats*B/tot, text:x.text, cont:x.cont}; t+=x.beats; return s; });
        if(list.length) last=list[list.length-1].text;
        segBars.push({list, segs});
      }
    } else {
      // Ohne Schlag-Striche: jeder Akkord g.len Takte; mit Strichen: jeder Strich ein Schlag
      let pos=0; const segs=[];
      row.items.forEach(x=>{ const len = row.slashes ? x.beats*4/o.ts.den : g.len*B; segs.push({on:pos, len, text:x.text}); pos+=len; last=x.text; });
      const total=Math.ceil(pos/B-EPS)*B||B;
      if(segs.length) segs[segs.length-1].len+= total-pos;
      for(let b0=0;b0<total-EPS;b0+=B){
        const inBar=[];
        segs.forEach(s=>{ const a=Math.max(s.on,b0), e=Math.min(s.on+s.len,b0+B); if(e-a>EPS) inBar.push({on:a-b0, len:e-a, text:s.text, cont:s.on<b0-EPS}); });
        segBars.push({list:inBar, segs:inBar});
      }
    }
    if(segBars.length>first){
      segBars[first].label=row.label;
      if(row.times>1){ segBars[first].repStart=true; const lb=segBars[segBars.length-1]; lb.repEnd=true; lb.times=row.times; }
    }
  }
  // Klingende Akkordnamen (Capo, Stimmung) passend zur Tonart schreiben
  const roots=[]; segBars.forEach(sb=>sb.segs.forEach(s=>{ const ct=chordTones(s.text); if(ct) roots.push(60+((ct.root+g.shift)%12+12)%12, 60+((ct.root+(ct.third||4)+g.shift)%12+12)%12); }));
  const fifths=roots.length ? detectKey(roots) : 0;
  for(const sb of segBars){
    const segs=[]; const names=[];
    for(const s of sb.segs){
      const ct=chordTones(s.text);
      if(!ct){ unknown++; continue; }
      const sh={root:(ct.root+g.shift+120)%12, bass:(ct.bass+g.shift+120)%12, third:ct.third, fifth:ct.fifth, ext:ct.ext, power:ct.power};
      segs.push({on:s.on, len:s.len, ct:sh});
      if(!s.cont) names.push({on:s.on, text:transposeChord(s.text, g.shift, fifths)});
    }
    let evs=accompBar(segs, B, o.ts, g.pattern, st, g.maxN);
    if(g.role==='rh' || g.role==='lh') evs=evs.filter(e=>e.hand===g.role);
    if(g.octave) evs.forEach(e=>{ e.midi=e.midi.map(m=>m+g.octave); });
    bars.push({events:evs, ts:o.ts, label:sb.label||null, chords:names, repStart:!!sb.repStart, repEnd:!!sb.repEnd, times:sb.times||0, alt:0});
  }
  return {bars, unknown, fifths};
}
export function tuneShift(tu){
  if(!tu) return 0;
  const n=tu.length, ref=REF[n]; if(!ref) return 0;
  return tu[n-3]-ref[n-3];
}
