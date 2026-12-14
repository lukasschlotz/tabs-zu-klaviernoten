/* Text-Tabs (Ultimate Guitar & Co.) lesen und in Takte setzen. Reiner Rechenteil ohne DOM. */
import { barRhythmMap, barSig } from './rhythmus.js';
import { EPS, FLAT, PC, SHARP, defaultTuning, scaleSpelling, tuningFromLetters } from './tonhoehen.js';

/* ---------- Text-Tabs (Ultimate Guitar & Co.) ---------- */
export const NAMED_TUNINGS = [
  [/drop\s*(c#|db)/i,'C#2 G#2 C#3 F#3 A#3 D#4'],
  [/drop\s*d\b(?!#)/i,'D2 A2 D3 G3 B3 E4'],
  [/drop\s*c\b(?!#)/i,'C2 G2 C3 F3 A3 D4'],
  [/drop\s*b\b/i,'B1 F#2 B2 E3 G#3 C#4'],
  [/drop\s*a\b/i,'A1 E2 A2 D3 F#3 B3'],
  [/half[\s-]*(step|tone)\s*down|halbton\s*tiefer|e\s*flat|\beb\b|\bd#\s*standard/i,'D#2 G#2 C#3 F#3 A#3 D#4'],
  [/(whole|full)[\s-]*(step|tone)\s*down|ganzton\s*tiefer|\bd\s*standard/i,'D2 G2 C3 F3 A3 D4'],
  [/\b(c#|db)\s*standard/i,'C#2 F#2 B2 E3 G#3 C#4'],
  [/\bc\s*standard/i,'C2 F2 A#2 D#3 G3 C4'],
  [/\bb\s*standard/i,'B1 E2 A2 D3 F#3 B3'],
  [/open\s*g\b/i,'D2 G2 D3 G3 B3 D4'],
  [/open\s*d\b/i,'D2 A2 D3 F#3 A3 D4'],
  [/open\s*e\b/i,'E2 B2 E3 G#3 B3 E4'],
  [/dadgad/i,'D2 A2 D3 G3 A3 D4'],
  [/standard|normal/i,'E2 A2 D3 G3 B3 E4']
];
export const SECTION_RE = /^(intro|outro|verse|strophe|vers|pre[\s\-]?chorus|post[\s\-]?chorus|chorus|refrain|bridge|middle\s?8|solo|guitar\s?solo|gitarrensolo|interlude|zwischenspiel|instrumental|break(down)?|riff|main\s?riff|coda|hook|ending|schluss|vorspiel|nachspiel|fill|build[\s\-]?up|drop|tag|teil|part|section|abschnitt|a\s?teil|b\s?teil)\b[\s\w\-\.#'’()]{0,14}$/i;
export const CHORD_TOK = /^\(?[A-H](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+)?\d{0,2}(?:(?:sus|add|maj|b|#|\+|-)?\d{1,2})*(?:\/[A-H](?:#|b)?)?\)?\*?$/;
export const LBL = /^(\s*)([A-Ha-h](?:#|b(?=\s*[|:\-]))?)?(?:\d(?=\s*\|))?\s*(\|\|?|:(?=[\-|]))?/;
export const TAB_CH = /[\-0-9|hpbrs\/\\~xX()\[\]<>.^*=:tvo ]/;
export const HARM = {12:12,24:24,7:19,19:19,5:24,4:28,9:28,16:28,3:31};

export function cleanText(raw){
  return String(raw||'').replace(/\r\n?/g,'\n').replace(/[   ]/g,' ').replace(/\t/g,'    ')
    .replace(/\[\/?(tab|ch)\]/gi,'').replace(/[–—−‒]/g,'-').replace(/[│┃]/g,'|');
}
export function tabLine(line){
  const m = LBL.exec(line); if(!m) return null;
  const content = line.slice(m[0].length);
  const t = /^(.*?[\-|0-9)>\]~*])(\s+\S*[A-Za-zÄÖÜäöü×].*?)?\s*$/.exec(content);
  if(!t) return null;
  const main = t[1];
  if(!/^[\-|:0-9(<\[*~x]/.test(main)) return null;
  let ok=0, dash=0;
  for(const ch of main){ if(TAB_CH.test(ch)) ok++; if(ch==='-') dash++; }
  if(dash<3 || ok < main.length*0.88) return null;
  return { label:m[2]||'', bar:!!m[3], content:main, tail:t[2]||'', pre:m[0].length };
}
export function repTimes(s){
  const m = /(?:^|[\s(\[])(?:[x×]\s*(\d{1,2})|(\d{1,2})\s*(?:x|×|mal\b|times\b))/i.exec(s||'');
  return m ? +(m[1]||m[2]) : 0;
}
export function sectionOf(line){
  const s=line.trim(); if(!s || s.length>40) return null;
  let m=/^\[([^\]]{1,36})\]$/.exec(s);
  if(m) return m[1].trim();
  const s2=s.replace(/[:：]\s*$/,'').replace(/^[#*=\s]+|[#*=\s]+$/g,'');
  if(s2 && SECTION_RE.test(s2) && /^[A-ZÄÖÜa-zäöü]/.test(s2)) return s2.charAt(0).toUpperCase()+s2.slice(1);
  return null;
}
export function chordLine(line){
  const out=[]; const re=/\S+/g; let m;
  while((m=re.exec(line))){
    const s=m[0];
    if(/^(\||x\d+|\d+x|N\.?C\.?|-+|\(?x?\d+x?\)?|\/)$/i.test(s)) continue;
    if(!CHORD_TOK.test(s)) return null;
    out.push({col:m.index, text:s.replace(/^\(|\)$|\*$/g,'')});
  }
  return out.length ? out : null;
}
/* Akkordname um semis Halbtöne verschieben, Schreibweise nach der (schon transponierten) Tonart.
   Wer H schreibt, bekommt H und B (deutsch), sonst B und Bb. */
export function transposeChord(text, semis, fifths){
  if(!semis) return text;
  const m=/^([A-H])(#|b)?(.*?)(?:\/([A-H])(#|b)?)?$/.exec(text);
  if(!m) return text;
  const german = m[1]==='H' || m[4]==='H';
  const name=(L,acc)=>{
    const pc=((PC[L]+(acc==='#'?1:acc==='b'?-1:0)+semis)%12+12)%12;
    const [S,a]=scaleSpelling(fifths)[pc] || (fifths>=0 ? SHARP[pc] : FLAT[pc]);
    if(german && S==='B') return a===0 ? 'H' : a===-1 ? 'B' : 'H#';
    return S+(a===1?'#':a===-1?'b':'');
  };
  return name(m[1],m[2])+m[3]+(m[4] ? '/'+name(m[4],m[5]) : '');
}
export function transposeChords(bars, semis, fifths){
  if(semis) bars.forEach(b=>{ b.chords=(b.chords||[]).map(c=>Object.assign({}, c, {text:transposeChord(c.text, semis, fifths)})); });
}
export function rowNotes(row, str){
  const out=[]; let c=0;
  while(c<row.length){
    const ch=row[c];
    if(ch>='0' && ch<='9'){
      let j=c; while(j<row.length && row[j]>='0' && row[j]<='9') j++;
      const run=row.slice(c,j), prev=row[c-1]||'', next=row[j]||'';
      const harm = prev==='<' || (prev==='[' && next===']');
      const paren = prev==='(';
      let k=0;
      while(k<run.length){
        const len = (k+1<run.length && run[k]!=='0' && +run.slice(k,k+2)<=24) ? 2 : 1;
        out.push({str, fret:+run.slice(k,k+len), c0:c+k, c1:c+k+len-1, harm, paren});
        k+=len;
      }
      // Bending: 7b9 oder 7b(9) klingt als Zielton 9, angeschlagen an der Stelle der 7
      if(row[j]==='b' && !harm){
        let t=j+1; const par=row[t]==='('; if(par) t++;
        let u=t; while(u<row.length && row[u]>='0' && row[u]<='9') u++;
        const last=out[out.length-1], to=+row.slice(t,u);
        if(u>t && to>last.fret && to-last.fret<=4){ last.fret=to; last.c1=u-1; j=u+(par && row[u]===')' ? 1 : 0); }
      }
      c=j; continue;
    }
    c++;
  }
  return out;
}
export function splitGroup(g){
  const hasBar = x => x.bar || x.content.includes('|');
  const nb=g.filter(hasBar).length, nl=g.filter(x=>x.label).length;
  while(g.length>4 && nb>g.length/2 && !hasBar(g[0])) g=g.slice(1);
  while(g.length>4 && nb>g.length/2 && !hasBar(g[g.length-1])) g=g.slice(0,-1);
  while(g.length>4 && nl>g.length/2 && !g[0].label) g=g.slice(1);
  while(g.length>4 && nl>g.length/2 && !g[g.length-1].label) g=g.slice(0,-1);
  if(g.length<4) return [];
  if(g.length<=8) return [g];
  const out=[];
  if(g.every(x=>x.label)){
    let st=0;
    for(let i=1;i<g.length;i++){
      if(i-st>=4 && g[i].label===g[st].label && g[i+1] && g[i+1].label===g[st+1].label){ out.push(g.slice(st,i)); st=i; }
    }
    out.push(g.slice(st));
    return out.filter(x=>x.length>=4 && x.length<=8);
  }
  for(const k of [6,4,7,5,8]) if(g.length%k===0){ for(let i=0;i<g.length;i+=k) out.push(g.slice(i,i+k)); return out; }
  return [];
}
export function makeSystem(g){
  const n=g.length, rows=g.map(x=>x.content);
  const W=Math.max(...rows.map(r=>r.length));
  const at=(r,c)=>r[c]||' ';
  const barCol=c=>rows.filter(r=>r[c]==='|').length >= Math.ceil(n/2);
  const dotCol=c=>c>=0 && c<W && rows.filter(r=>/[:*o]/.test(at(r,c))).length>=2 && rows.every(r=>/[:*o|\- ]/.test(at(r,c)));
  const groups=[];
  for(let c=0;c<W;c++){
    if(!barCol(c)) continue;
    let a=c, b=c; while(b+1<W && barCol(b+1)) b++;
    const gr={a,b,repEnd:false,repStart:false};
    if(dotCol(a-1)){ gr.repEnd=true; gr.a=a-1; }
    if(dotCol(b+1)){ gr.repStart=true; gr.b=b+1; }
    groups.push(gr); c=gr.b;
  }
  const notes=[]; rows.forEach((r,i)=>notes.push(...rowNotes(r,i)));
  const startBar = g.filter(x=>x.bar).length >= Math.ceil(n/2);
  const bounds=[{a:-1,b:-1,edge:true}, ...groups, {a:W,b:W,edge:true}];
  const segs=[];
  for(let k=0;k<bounds.length-1;k++){
    let s=bounds[k].b+1; const e=bounds[k+1].a;
    let repStart=!!bounds[k].repStart; const repEnd=!!bounds[k+1].repEnd;
    if(bounds[k].edge && dotCol(s)){ repStart=true; s++; }
    if(e<=s) continue;
    const has=notes.some(x=>x.c0>=s && x.c0<e);
    if(!has && (bounds[k+1].edge || (bounds[k].edge && !startBar && e-s<3))) continue;
    segs.push({s, e, repStart, repEnd, closed: (!bounds[k].edge || startBar) && !bounds[k+1].edge});
  }
  let times=0; g.forEach(x=>{ const t=repTimes(x.tail); if(t>times) times=t; });
  return { n, labels:g.map(x=>x.label), segs, notes, times, noBars:groups.length===0, pre:g[0].pre };
}
export function parseTextTab(raw){
  const lines=cleanText(raw).split('\n');
  const P={systems:[], tuningLetters:null, tuningNamed:null, capo:null};
  const tl=lines.map(tabLine);
  lines.forEach((L,i)=>{
    if(tl[i]) return;
    if(!P.tuningLetters && !P.tuningNamed){
      const m=/\b(?:tuning|stimmung)\b\s*[:=\-]?\s*(.*)$/i.exec(L);
      if(m){
        const r=m[1].trim();
        if(/^[A-Ha-h#b\s,\-\/|]+$/.test(r)){ const ls=r.match(/[A-Ha-h](?:#|b)?/g); if(ls && ls.length>=4 && ls.length<=8) P.tuningLetters=ls; }
        if(!P.tuningLetters) for(const [re,t] of NAMED_TUNINGS) if(re.test(r)){ P.tuningNamed=t; break; }
      } else if(L.trim().length<50 && /drop\s*[a-g]|half[\s-]*step\s*down|whole[\s-]*step\s*down|halbton\s*tiefer|ganzton\s*tiefer|dadgad|open\s*[gde]\s*tuning/i.test(L)){
        for(const [re,t] of NAMED_TUNINGS) if(re.test(L)){ P.tuningNamed=t; break; }
      }
    }
    if(P.capo===null){ const m=/\b(?:capo|kapo(?:daster)?)\b[^\d\n]{0,14}(\d{1,2})/i.exec(L); if(m && +m[1]<=12) P.capo=+m[1]; }
  });
  let pending=null, i=0;
  while(i<lines.length){
    if(!tl[i]){ const lab=sectionOf(lines[i]); if(lab) pending=lab; i++; continue; }
    let j=i; const grp=[]; while(j<lines.length && tl[j]){ grp.push(tl[j]); j++; }
    let chords=null;
    for(let k=i-1;k>=Math.max(0,i-4);k--){
      if(tl[k]) break;
      if(!lines[k].trim()) continue;
      const c=chordLine(lines[k]); if(c){ chords=c; break; }
      if(/^[\s.\-|~*xX\d]*(p\.?\s?m\.?|let\s*ring|palm\s*mute|harm\.?|vib\.?)[\s.\-|~*xX\d\w]*$/i.test(lines[k]) || /^[\s\-|~.]+$/.test(lines[k])) continue;
      break;
    }
    let times=0; const nx=lines[j];
    if(nx && nx.trim().length<40 && !chordLine(nx)) times=repTimes(nx);
    const subs=splitGroup(grp);
    subs.forEach((g,si)=>{
      const sys=makeSystem(g);
      if(!sys.segs.length) return;
      if(si===0){ sys.label=pending; pending=null; if(chords) sys.chords=chords.map(c=>({col:c.col-g[0].pre, text:c.text})); }
      if(si===subs.length-1 && times) sys.times=Math.max(sys.times, times);
      P.systems.push(sys);
    });
    i=j;
  }
  return P;
}
export function modeOf(a, def){ const c={}; let best=def, bc=0; for(const v of a){ c[v]=(c[v]||0)+1; if(c[v]>bc||(c[v]===bc&&v<best)){ bc=c[v]; best=v; } } return best; }
export function median(a){ if(!a.length) return 0; const s=a.slice().sort((x,y)=>x-y); return s[Math.floor(s.length/2)]; }
/* Takte mit Dreiergruppen (6/8, 12/8 …) brauchen keine Triolen */
export const tripOK=o=>!(o.ts && o.ts.den===8 && o.ts.num%3===0);
export function quantize(evs, rel, B, mode, trip){
  const k=evs.length; if(!k) return;
  if(mode==='even') rel=evs.map((e,i)=>i*B/k);
  const tries = mode==='8' ? [0.5] : mode==='16' ? [0.25] : mode==='3' ? [1/3] : trip ? [1,0.5,0.25,1/3] : [1,0.5,0.25];
  let q=null;
  for(const g of tries){
    const c=rel.map(r=>Math.round(r/g+1e-9)*g);
    const err=Math.max(...rel.map((r,i)=>Math.abs(r-c[i])));
    const ordered=c.every((v,i)=>i===0||v>c[i-1]+EPS) && c[k-1]<B-EPS;
    if(ordered && (mode==='8'||mode==='16'||mode==='3'||err<=g*0.3+EPS)){ q=c; break; }
  }
  if(!q){
    let g = mode==='3' ? 1/3 : mode==='16' ? 0.25 : mode==='8' || k*0.5<=B+EPS ? 0.5 : 0.25;
    while(k*g>B+EPS && g>0.125) g/=2;
    if(k*g>B+EPS) evs.length=Math.floor(B/g+EPS);
    const n=evs.length; q=[];
    for(let i=0;i<n;i++){ let v=Math.round(rel[i]/g)*g; if(i>0) v=Math.max(v,q[i-1]+g); v=Math.min(v,B-(n-i)*g); q.push(v); }
  }
  evs.forEach((e,i)=>{ e.on=q[i]; e.dur=(i<evs.length-1?q[i+1]:B)-q[i]; });
}
/* Ziffern stehen meist in festen Abständen (z. B. alle 2 Zeichen = Achtel). Passt die Taktbreite ungefähr
   zu 4, 8 oder 16 solcher Schritte, wird direkt auf dieses Raster gelegt, auch wenn der Takt etwas zu kurz
   oder zu lang getippt ist. */
export function snapUnit(offs, W, u, B, mode, trip){
  if(!u || mode==='even') return null;
  const grids = mode==='8' ? [0.5] : mode==='16' ? [0.25] : mode==='3' ? [1/3] : trip ? [0.5,0.25,1,1/3] : [0.5,0.25,1];
  const raw=W/u; let best=null;
  for(const g of grids){ const slots=B/g, d=Math.abs(raw-slots); if(d<=Math.max(1,slots*0.13)+EPS && (!best || d<best.d-EPS)) best={g,d}; }
  if(!best) return null;
  const k=offs.map(v=>v/u);
  if(k.some(v=>Math.abs(v-Math.round(v))>0.26)) return null;
  const q=k.map(v=>Math.round(v)*best.g);
  if(!q.every((v,i)=>i===0 || v>q[i-1]+EPS) || q[q.length-1]>B-best.g+EPS) return null;
  return q;
}
export function sysTuning(sys, tu){
  if(tu && tu.length===sys.n) return [tu,'given'];
  if(sys.labels.every(Boolean)){ const t=tuningFromLetters(sys.labels.slice().reverse()); if(t) return [t,'labels']; }
  return [defaultTuning(sys.n),'default'];
}
export function textBars(P, tk, o){
  const B=o.B, firsts=[], widths=[];
  for(const sys of P.systems) for(const sg of sys.segs){
    const ns=sys.notes.filter(x=>x.c0>=sg.s && x.c0<sg.e);
    if(ns.length) firsts.push(Math.min(...ns.map(x=>x.c0))-sg.s);
    if(sg.closed && !sys.noBars) widths.push(sg.e-sg.s);
  }
  const pad=modeOf(firsts.filter(v=>v<=3), 1);
  const cpb=o.cpb>0 ? o.cpb : (median(widths) || 16);
  const pending=[]; let notes=0, noBars=false, firstTun=null;
  for(const sys of P.systems){
    const n=sys.n; const [tun,src]=sysTuning(sys, tk.tuning);
    if(!firstTun) firstTun={tun,src};
    let segs=sys.segs;
    if(sys.noBars){
      noBars=true; segs=[];
      for(const sg of sys.segs){
        const parts=[]; let s=sg.s;
        while(s<sg.e){
          const e=Math.min(sg.e, parts.length ? s+cpb : sg.s+pad+cpb);
          if(e-s<cpb/4 && parts.length && !sys.notes.some(x=>x.c0>=s && x.c0<e)) break;
          parts.push({s, e, nopad:parts.length>0}); s=e;
        }
        parts.forEach((pt,q)=>segs.push(Object.assign(pt, {repStart:q===0&&sg.repStart, repEnd:q===parts.length-1&&sg.repEnd})));
      }
    }
    segs.forEach((sg,si)=>pending.push({sys, tun, sg, si, last:si===segs.length-1}));
  }
  // 1. Ereignisse (gleichzeitige Ziffern = Akkord) je Takt
  const gaps=[];
  pending.forEach(pd=>{
    const {sys, tun, sg}=pd, n=sys.n;
    const ns=sys.notes.filter(x=>x.c0>=sg.s && x.c0<sg.e).sort((a,b)=>a.c0-b.c0||a.str-b.str);
    const evs=[];
    for(const x of ns){
      const midi=tun[n-1-x.str] + (x.harm ? (HARM[x.fret]!==undefined?HARM[x.fret]:x.fret) : x.fret) + tk.capo + tk.octave;
      let e=null;
      for(let q=evs.length-1;q>=0 && q>=evs.length-3;q--){ const c=evs[q]; if(!c.strs.includes(x.str) && x.c0<=c.c1 && x.c1>=c.c0){ e=c; break; } }
      if(e){ if(!e.midi.includes(midi)) e.midi.push(midi); e.strs.push(x.str); e.c0=Math.min(e.c0,x.c0); e.c1=Math.max(e.c1,x.c1); if(x.paren) e.tied.push(midi); }
      else evs.push({c0:x.c0, c1:x.c1, strs:[x.str], midi:[midi], tied:x.paren?[midi]:[]});
    }
    evs.forEach((e,i)=>{ e.midi.sort((a,b)=>a-b); if(i) gaps.push(e.c0-evs[i-1].c0); });
    pd.evs=evs;
    pd.sig=barSig(sg.e-sg.s, ns, sg.s);
  });
  const unit=modeOf(gaps.filter(v=>v>=1 && v<=6), 0);
  const rmap=barRhythmMap(tk.rhythms, pending.map(pd=>pd.sig));
  // 2. Rhythm je Takt
  const bars=[];
  pending.forEach(({sys, sg, si, last, evs})=>{
    {
      const mode=rmap[bars.length]||o.rhythm; // Rhythmus nur für diesen Takt, sonst die allgemeine Einstellung
      const W=sg.e-sg.s, p=sg.nopad ? 0 : Math.min(pad, Math.max(0,W-2));
      // Steht die erste Ziffer höchstens ein Zeichen neben dem üblichen Rand, zählt das noch als Taktanfang
      const off0=evs.length ? evs[0].c0-sg.s-p : 0, shift=off0<=1 ? off0 : 0, We=Math.max(1, W-p-shift);
      const offs=evs.map(e=>Math.max(0, e.c0-sg.s-p-shift));
      let q=null;
      if(evs.length){
        q=snapUnit(offs, We, unit, B, mode, tripOK(o));
        if(!q && evs.length>=3){ const lg=[]; evs.forEach((e,i)=>{ if(i) lg.push(e.c0-evs[i-1].c0); }); const lu=modeOf(lg,0); if(lu!==unit) q=snapUnit(offs, We, lu, B, mode, tripOK(o)); }
      }
      if(q) evs.forEach((e,i)=>{ e.on=q[i]; e.dur=(i<evs.length-1?q[i+1]:B)-q[i]; });
      else quantize(evs, offs.map(v=>v/We*B), B, mode, tripOK(o));
      notes+=evs.reduce((a,e)=>a+e.midi.length,0);
      const chords=[];
      (sys.chords||[]).forEach(c=>{
        if(c.col<sg.s-1 || c.col>=sg.e) return;
        let best=null, bd=3; evs.forEach(e=>{ const d=Math.abs(e.c0-c.col); if(d<bd){ bd=d; best=e; } });
        const on = best ? best.on : Math.min(B-0.5, Math.max(0, Math.round(Math.max(0,c.col-sg.s-p)/Math.max(1,W-p)*B*2)/2));
        if(!chords.some(x=>Math.abs(x.on-on)<EPS)) chords.push({on, text:c.text});
      });
      const first=si===0, rep=sys.times>1;
      const repEnd=sg.repEnd||(last&&rep);
      bars.push({events:evs.map(e=>({on:e.on,dur:e.dur,midi:e.midi,tied:e.tied})), label:first?(sys.label||null):null, chords,
        repStart:sg.repStart||(first&&rep), repEnd, times:repEnd?(rep?sys.times:2):0, alt:0});
    }
  });
  bars.forEach((b,i)=>{ b.src=i; b.sig=pending[i].sig; if(rmap[i]) b.rhythm=rmap[i]; });
  return {bars, meta:{notes, pad, cpb, noBars, firstTun, unit}};
}
