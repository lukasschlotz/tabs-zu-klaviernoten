/* Tab-PDFs (Export von Ultimate Guitar): Tab-Zeilen, Bünde und Takte aus einer gerenderten Seite und ihren Textstücken.
   Reiner Rechenteil ohne DOM: Die Seite liefert die Bildpunkte (RGBA) und die Textstücke von PDF.js. */
import { SECTION_RE, quantize } from './texttab.js';
import { defaultTuning } from './tonhoehen.js';
import { glyphTokens, tempoMark } from './bildtabs.js';

/* Eine Seite auswerten. data: RGBA-Bildpunkte (W × H), texts: [{str, x, yb, fs, w}] in denselben Koordinaten.
   Ohne Ziffern in der Schrift (Tabs nur als Bild) liest glyphTokens sie aus den Bildpunkten; digits: andere Formen (Tests). */
export function analysePage(data, W, H, texts, digits){
  const dark=new Uint8Array(W*H);
  for(let i=0,j=0;i<dark.length;i++,j+=4){ const l=data[j]*0.3+data[j+1]*0.59+data[j+2]*0.11; dark[i]=l<170?1:0; }
  const gapAllow=Math.round(W*0.02), minLen=W*0.22;
  const rows=[];
  for(let y=0;y<H;y++){
    let best=null, lastDark=-1e9, curStart=-1; const off=y*W;
    for(let x=0;x<W;x++){
      if(dark[off+x]){
        if(x-lastDark>gapAllow){ if(curStart>=0 && lastDark-curStart>(best?best[1]-best[0]:0)) best=[curStart,lastDark]; curStart=x; }
        lastDark=x;
      }
    }
    if(curStart>=0 && lastDark-curStart>(best?best[1]-best[0]:0)) best=[curStart,lastDark];
    if(best && best[1]-best[0]>=minLen){
      let c=0; for(let x=best[0];x<=best[1];x++) c+=dark[off+x];
      if(c/(best[1]-best[0]+1)>0.6) rows.push({y, x0:best[0], x1:best[1]});
    }
  }
  const lines=[];
  for(const r of rows){
    const L=lines[lines.length-1];
    if(L && r.y-L.yEnd<=1 && Math.abs(r.x0-L.x0)<W*0.05){ L.yEnd=r.y; L.ys.push(r.y); L.x0=Math.min(L.x0,r.x0); L.x1=Math.max(L.x1,r.x1); }
    else lines.push({yEnd:r.y, ys:[r.y], x0:r.x0, x1:r.x1});
  }
  lines.forEach(l=>{ l.y=l.ys.reduce((a,b)=>a+b,0)/l.ys.length; l.th=l.ys.length; });
  const thin=lines.filter(l=>l.th<=Math.max(6,H*0.004));
  const groups=[];
  for(const l of thin){
    const g=groups[groups.length-1];
    if(g){
      const last=g[g.length-1], gap=l.y-last.y, ref=g.length>1?g[1].y-g[0].y:null;
      const overlap=Math.min(l.x1,last.x1)-Math.max(l.x0,last.x0) > 0.5*Math.min(l.x1-l.x0,last.x1-last.x0);
      if(overlap && gap<H*0.03 && (ref===null ? gap>3 : Math.abs(gap-ref)<=ref*0.22)){ g.push(l); continue; }
    }
    groups.push([l]);
  }
  const tokens=[];
  for(const t of texts){
    const s=t.str; if(!/\d/.test(s)) continue;
    const cw=t.w/Math.max(1,s.length);
    const re=/\(?(\d{1,3})\)?/g; let m;
    while((m=re.exec(s))){
      tokens.push({val:m[1], x:t.x+cw*(m.index+m[0].length/2), xl:t.x+cw*m.index, xr:t.x+cw*(m.index+m[0].length), cy:t.yb-t.fs*0.36, fs:t.fs, paren:m[0].includes('(')});
    }
  }
  const image=!tokens.length, tg=groups.filter(g=>g.length>=4 && g.length<=8);
  if(image) tokens.push(...glyphTokens(dark, W, H, tg, digits));
  // Tempo (♩ = 120): aus der Schrift, sonst aus dem Bild über der obersten Zeile. Seine Zahl ist weder Takt- noch Pausenzahl.
  const marks=image ? [tg.length && tempoMark(dark, W, H, tg[0], 0, digits)].filter(Boolean) : textTempos(texts);
  for(const tk of tokens) if(marks.some(mk=>Math.abs(tk.cy-mk.cy)<tk.fs*0.3 && tk.x>mk.xl-tk.fs*0.3 && tk.x<mk.xr+tk.fs*0.3)) tk.tempo=true;
  const staves=[];
  for(const g of groups){
    if(g.length<4 || g.length>8) continue;
    const sp=(g[g.length-1].y-g[0].y)/(g.length-1);
    const x0=Math.min(...g.map(l=>l.x0)), x1=Math.max(...g.map(l=>l.x1));
    const notes=[];
    for(const tk of tokens){
      if(tk.above || tk.x<x0-sp || tk.x>x1+sp) continue;
      const idx=Math.round((tk.cy-g[0].y)/sp);
      if(idx<0 || idx>=g.length) continue;
      if(Math.abs(tk.cy-(g[0].y+idx*sp))>sp*0.42) continue;
      if(tk.fs>sp*1.6 || tk.val.length>2) continue;
      notes.push({str:idx, val:tk.val, x:tk.x, xl:tk.xl, xr:tk.xr, fs:tk.fs, paren:tk.paren});
    }
    const weak=notes.length<2 && !(g.length===6 && notes.length>=1);
    notes.sort((a,b)=>a.str-b.str||a.x-b.x);
    const merged=[];
    for(const n of notes){
      const p=merged[merged.length-1];
      if(p && p.str===n.str && n.xl-p.xr<n.fs*0.15 && (p.val+n.val).length<=2 && +(p.val+n.val)<=30){ p.val+=n.val; p.xr=n.xr; p.x=(p.xl+p.xr)/2; p.paren=p.paren||n.paren; }
      else merged.push({...n});
    }
    const fsList=merged.map(n=>n.fs).sort((a,b)=>a-b); const fsMed=fsList.length?fsList[Math.floor(fsList.length/2)]:0;
    merged.forEach(n=>{ n.grace=fsMed && n.fs<fsMed*0.8; });
    const finalNotes=[];
    for(const n of merged){
      const v=+n.val;
      if(v>30 && n.val.length===2){ const w=(n.xr-n.xl)/2; finalNotes.push({str:n.str,fret:+n.val[0],x:n.xl+w/2,grace:n.grace}); finalNotes.push({str:n.str,fret:+n.val[1],x:n.xr-w/2,grace:n.grace}); }
      else finalNotes.push({str:n.str,fret:v,x:n.x,grace:n.grace,tied:!!n.paren});
    }
    const yt=Math.round(g[0].y), yb=Math.round(g[g.length-1].y), hh=yb-yt+1;
    const cols=[];
    for(let x=Math.max(0,Math.floor(x0-3)); x<=Math.min(W-1,Math.ceil(x1+3)); x++){
      let c=0; for(let y=yt;y<=yb;y++) c+=dark[y*W+x];
      if(c/hh>=0.9) cols.push(x);
    }
    const bl=[];
    for(const x of cols){ const L=bl[bl.length-1]; if(L && x-L.b<=Math.max(3,sp*0.6)) L.b=x; else bl.push({a:x,b:x}); }
    const bars=bl.filter(b=>b.b-b.a<sp*1.2).map(b=>(b.a+b.b)/2);
    if(!bars.length || bars[0]-x0>sp) bars.unshift(x0);
    if(x1-bars[bars.length-1]>sp) bars.push(x1);
    const barRanges=[];
    for(let i=0;i<bars.length-1;i++) if(bars[i+1]-bars[i]>=sp*2.5) barRanges.push([bars[i],bars[i+1]]);
    const multi=barRanges.map(([a,b])=>{
      if(finalNotes.some(n=>n.x>a && n.x<b)) return 1;
      const w=b-a;
      // Aus dem Bild nur eine große Zahl genau über der Mitte (links davon steht oft das Tempo)
      const t=tokens.find(tk=>tk.x>a+w*0.25 && tk.x<b-w*0.25 && tk.cy<g[0].y && tk.cy>g[0].y-sp*5 && +tk.val>1 && !tk.tempo && (!tk.above || (tk.bold && Math.abs(tk.x-(a+b)/2)<w*0.2 && +tk.val<100)));
      return t ? Math.min(+t.val,999) : 1;
    });
    const barNums=barRanges.map(([a])=>{
      let best=null;
      for(const tk of tokens){
        if(tk.cy>=g[0].y || tk.cy<g[0].y-sp*3 || tk.x<a-sp || tk.x>a+sp*2.5 || tk.fs>sp*1.5 || tk.paren || tk.bold || tk.tempo) continue;
        if(!best || Math.abs(tk.x-a)<Math.abs(best.x-a)) best=tk;
      }
      return best ? +best.val : null;
    });
    staves.push({lines:g.map(l=>l.y), sp, x0, x1, nStrings:g.length, notes:finalNotes, barRanges, multi, weak, barNums, image});
  }
  const strong=staves.filter(s=>!s.weak);
  const keep=staves.filter(s=>!s.weak || strong.some(r=>r.nStrings===s.nStrings && Math.abs(r.sp-s.sp)<r.sp*0.15 && s.barRanges.length>=1));
  assignSections(keep, texts);
  // Das Tempo gehört zur nächsten Tab-Zeile darunter; für den Song zählt das erste
  for(const mk of marks){
    const s=keep.find(s=>s.lines[0]>mk.cy);
    if(s && !s.tempo && mk.bpm>=30 && mk.bpm<=300) s.tempo=mk.bpm;
  }
  return keep;
}
/* Tempoangaben aus der Schrift: Notenzeichen, „=“ und Zahl (♩ = 120; bei Ultimate Guitar ein Zeichen aus der Notenschrift).
   Liefert [{bpm, cy, xl, xr}] in Vierteln je Minute (xl, xr: die Zahl): Achtel zählen halb, Halbe doppelt, ein Punkt dahinter anderthalbfach. */
const NOTE_LEN={'\uECA2':4, '\uECA3':2, '\uECA4':2, '\uECA5':1, '\uECA6':1, '\uECA7':0.5, '\uECA8':0.5, '\uECA9':0.25, '\uECAA':0.25,
  '\u2669':1, '\u266A':0.5, '\u{1D15D}':4, '\u{1D15E}':2, '\u{1D15F}':1, '\u{1D160}':0.5, '\u{1D161}':0.25};
export function textTempos(texts){
  const out=[];
  for(const t of texts){
    const cw=t.w/Math.max(1,t.str.length);
    let m=/=\s*(\d{2,3})(?!\d)/.exec(t.str), num, at, xl, xr;
    if(m){ num=+m[1]; at=m.index; xr=t.x+cw*(m.index+m[0].length); xl=xr-cw*m[1].length; }
    else if(/=\s*$/.test(t.str)){
      // „=“ und Zahl als zwei Stücke
      const nx=texts.find(o=>o!==t && Math.abs(o.yb-t.yb)<t.fs*0.3 && o.x>=t.x+t.w-t.fs*0.2 && o.x-(t.x+t.w)<t.fs*1.5 && /^\s*\d{2,3}(?!\d)/.test(o.str));
      if(!nx) continue;
      num=+/\d+/.exec(nx.str)[0]; at=t.str.lastIndexOf('='); xl=nx.x; xr=nx.x+nx.w;
    } else continue;
    // Links vom „=“: im selben Stück und in Stücken kurz davor auf derselben Grundlinie
    const xEq=t.x+cw*at;
    const left=texts.filter(o=>o!==t && Math.abs(o.yb-t.yb)<Math.max(o.fs,t.fs)*0.5 && o.x+o.w<=t.x+1 && xEq-(o.x+o.w)<t.fs*1.5)
      .sort((a,b)=>a.x-b.x).map(o=>o.str).join('')+t.str.slice(0,at);
    const ch=[...left.replace(/\s+/g,'')];
    let k=ch.length-1, dot=false;
    if(k>=0 && /[.\uECB7\u{1D16D}]/u.test(ch[k])){ dot=true; k--; }
    const len=k>=0 ? NOTE_LEN[ch[k]] : undefined;
    // Ohne Notenzeichen nur eine glaubhafte Zahl und nichts wie „x=120“ davor
    if(!len && ((k>=0 && /[\p{L}\d]/u.test(ch[k])) || num<30 || num>300)) continue;
    out.push({bpm:Math.round(num*(len||1)*(dot?1.5:1)), cy:t.yb-t.fs*0.36, xl, xr});
  }
  return out;
}
export function textLines(texts){
  const items=texts.slice().sort((a,b)=>a.yb-b.yb||a.x-b.x);
  const lines=[];
  for(const t of items){
    const L=lines.find(l=>Math.abs(l.yb-t.yb)<t.fs*0.3 && Math.abs(l.fs-t.fs)<t.fs*0.25 && t.x-l.xr<t.fs*1.2 && t.x-l.xr>-t.fs*0.5);
    if(L){ L.str+=(t.x-L.xr>t.fs*0.15?' ':'')+t.str; L.xr=Math.max(L.xr,t.x+t.w); }
    else lines.push({str:t.str, x:t.x, xr:t.x+t.w, yb:t.yb, fs:t.fs});
  }
  return lines;
}
export function assignSections(staves, texts){
  staves.forEach(st=>st.labels=st.barRanges.map(()=>null));
  for(const L of textLines(texts)){
    const label=L.str.replace(/\s+/g,' ').trim();
    if(label.length>28 || !SECTION_RE.test(label) || !/^[A-ZÄÖÜ]/.test(label)) continue;
    const nb=texts.filter(t=>Math.abs(t.yb-L.yb)<L.fs*0.3 && Math.abs(t.fs-L.fs)<L.fs*0.2 && (t.x+t.w<L.x-L.fs*0.2 || t.x>L.xr+L.fs*0.2) && Math.min(Math.abs(t.x+t.w-L.x),Math.abs(t.x-L.xr))<L.fs*6 && /[A-Za-zÄÖÜäöü]/.test(t.str));
    if(nb.length) continue;
    let best=null, bd=Infinity;
    for(const st of staves){ const d=st.lines[0]-L.yb; if(d>0 && d<st.sp*9 && d<bd && L.x<st.x1 && L.xr>st.x0-st.sp*4){ bd=d; best=st; } }
    if(!best || !best.barRanges.length) continue;
    let bi=0, bx=Infinity;
    best.barRanges.forEach(([a],i)=>{ const d=Math.abs(L.x-a); if(d<bx){ bx=d; bi=i; } });
    best.labels[bi]=best.labels[bi] ? best.labels[bi]+' · '+label : label;
  }
}
export function pdfBars(an, tuning, capo, octave, B, rhythm, rmap){
  const bars=[];
  for(const st of an.staves){
    const n=st.nStrings;
    const tun=(tuning && tuning.length===n) ? tuning : defaultTuning(n);
    st.barRanges.forEach(([bx0,bx1],bi)=>{
      const ns=st.notes.filter(no=>no.x>bx0 && no.x<bx1 && !no.grace).sort((a,b)=>a.x-b.x);
      const evs=[];
      for(const no of ns){
        const midi=tun[n-1-no.str]+no.fret+capo+octave;
        const e=evs[evs.length-1];
        if(e && no.x-e.x<st.sp*0.55 && !e.strs.includes(no.str)){ if(!e.midi.includes(midi)) e.midi.push(midi); e.strs.push(no.str); e.xs.push(no.x); e.x=e.xs.reduce((a,b)=>a+b)/e.xs.length; if(no.tied) e.tied.push(midi); }
        else evs.push({x:no.x, xs:[no.x], strs:[no.str], midi:[midi], tied:no.tied?[midi]:[]});
      }
      evs.forEach(e=>e.midi.sort((a,b)=>a-b));
      pdfDurations(evs, bx0, bx1, B, (rmap && rmap[bars.length]) || rhythm);
      bars.push({src:bars.length, rhythm:rmap && rmap[bars.length], events:evs, num:st.barNums?st.barNums[bi]:null, multi:(st.multi && !evs.length)?st.multi[bi]:1, label:st.labels?st.labels[bi]:null, chords:[], image:!!st.image});
    });
  }
  // Aus dem Bild gelesene Taktnummern nur, wenn der Takt davor oder danach dazu passt: Eine falsch gelesene oder am Rand
  // abgeschnittene Nummer schöbe sonst leere Takte ein. Fehlt die erste, ist es Takt 1.
  const odd=bars.map((b,i)=>b.image && b.num!==null && !((bars[i-1] && bars[i-1].num===b.num-1) || (bars[i+1] && bars[i+1].num===b.num+1)));
  bars.forEach((b,i)=>{ if(odd[i]) b.num=null; });
  const useNums=bars.filter(b=>b.num!==null).length>=bars.length*0.5;
  const out=[]; let last=bars.length && bars[0].image && bars[0].num===null ? 0 : null;
  bars.forEach(b=>{
    if(useNums && b.num!==null && last!==null && b.num>last+1 && b.num-last-1<=64 && out.length && !out[out.length-1].events.length) for(let r=0;r<b.num-last-1;r++) out.push({events:[], chords:[]});
    out.push(b);
    if(!useNums && b.multi>1) for(let r=0;r<b.multi-1;r++) out.push({events:[], chords:[]});
    if(b.num!==null) last=b.num; else if(last!==null) last++;
  });
  return out;
}
export function pdfDurations(evs, bx0, bx1, B, rhythm){
  const k=evs.length; if(!k) return;
  const xs=evs.map(e=>e.x), gaps=[];
  for(let i=0;i<k;i++) gaps.push((i<k-1?xs[i+1]:bx1)-xs[i]);
  const total=gaps.reduce((a,b)=>a+b,0)||1; let acc=0;
  const rel=gaps.map(g=>{ const p=acc/total*B; acc+=g; return p; });
  rel[0]=0;
  quantize(evs, rel, B, rhythm==='auto' ? '8' : rhythm);
}
