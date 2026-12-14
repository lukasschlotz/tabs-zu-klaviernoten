/* Tonhöhen, Stimmungen, Tonarten und Schreibweise. Reiner Rechenteil ohne DOM. */
export const EPS = 1e-6;
/* ---------- Tonhöhen ---------- */
export const PC = {C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
export function parseNote(s){
  const m = /^([A-Ha-h])(#|b|is|es)?(-?\d)?$/.exec(String(s).trim());
  if(!m) return null;
  let pc = PC[m[1].toUpperCase()];
  if(m[2]==='#'||m[2]==='is') pc++;
  if(m[2]==='b'||m[2]==='es') pc--;
  return { pc:(pc+12)%12, oct: m[3]!==undefined ? +m[3] : null };
}
export function tuningFromString(str){
  const parts = String(str||'').trim().split(/[\s,]+/).filter(Boolean);
  const out = [];
  for(const p of parts){ const n = parseNote(p); if(!n || n.oct===null) return null; out.push(12*(n.oct+1)+n.pc); }
  return out.length>=4 && out.length<=8 ? out : null;
}
export const REF = {4:[28,33,38,43],5:[23,28,33,38,43],6:[40,45,50,55,59,64],7:[35,40,45,50,55,59,64],8:[30,35,40,45,50,55,59,64]};
export function tuningFromLetters(letters){
  const ref = REF[letters.length]; if(!ref) return null;
  const r = letters.map((l,i)=>{ const n=parseNote(l); if(!n) return null;
    let best=null; for(let m=ref[i]-6;m<=ref[i]+6;m++) if(((m%12)+12)%12===n.pc && (best===null||Math.abs(m-ref[i])<Math.abs(best-ref[i]))) best=m;
    return best; });
  return r.every(v=>v!==null) ? r : null;
}
export function defaultTuning(n){ return (REF[n]||REF[6]).slice(); }

export const KEYS = {0:['C',0],1:['G',0],2:['D',0],3:['A',0],4:['E',0],5:['B',0],6:['F',1],'-1':['F',0],'-2':['B',-1],'-3':['E',-1],'-4':['A',-1],'-5':['D',-1]};
export const VFKEY = {0:'C',1:'G',2:'D',3:'A',4:'E',5:'B',6:'F#','-1':'F','-2':'Bb','-3':'Eb','-4':'Ab','-5':'Db'};
export const LETTERS = ['C','D','E','F','G','A','B'];
export const NAT = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
export const SHARP = [['C',0],['C',1],['D',0],['D',1],['E',0],['F',0],['F',1],['G',0],['G',1],['A',0],['A',1],['B',0]];
export const FLAT  = [['C',0],['D',-1],['D',0],['E',-1],['E',0],['F',0],['G',-1],['G',0],['A',-1],['A',0],['B',-1],['B',0]];
export const scaleCache = {};
export function scaleSpelling(fifths){
  if(scaleCache[fifths]) return scaleCache[fifths];
  const [tl,ta] = KEYS[fifths]; const tpc=(NAT[tl]+ta+12)%12; const li=LETTERS.indexOf(tl);
  const map={};
  [0,2,4,5,7,9,11].forEach((s,i)=>{ const L=LETTERS[(li+i)%7]; const pc=(tpc+s)%12; let a=pc-NAT[L]; if(a>6)a-=12; if(a<-6)a+=12; map[pc]=[L,a]; });
  return scaleCache[fifths]=map;
}
export function spell(midi, fifths){
  const pc=((midi%12)+12)%12; const sc=scaleSpelling(fifths);
  const [L,a] = sc[pc] || (fifths>=0 ? SHARP[pc] : FLAT[pc]);
  return { step:L, alter:a, oct: Math.round((midi-a-NAT[L])/12)-1 };
}
export function vfKey(sp){ const acc = sp.alter===1?'#':sp.alter===-1?'b':sp.alter===2?'##':sp.alter===-2?'bb':''; return sp.step.toLowerCase()+acc+'/'+sp.oct; }
export function noteName(m){ const s=spell(m,0); return (s.step==='B'?'H':s.step)+(s.alter===1?'#':s.alter===-1?'b':'')+s.oct; }
export function tuningText(tu){ return tu.map(noteName).join(' '); }
export function detectKey(midis){
  const cnt=new Array(12).fill(0); midis.forEach(m=>cnt[((m%12)+12)%12]++);
  let best=0, bestScore=Infinity;
  for(const f of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
    const sc=scaleSpelling(f); let out=0; for(let pc=0;pc<12;pc++) if(!sc[pc]) out+=cnt[pc];
    const score=out+Math.abs(f)*0.01*midis.length/50;
    if(score<bestScore){ bestScore=score; best=f; }
  }
  return best;
}
