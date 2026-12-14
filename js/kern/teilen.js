/* Teilen per Link: Zustand ⇄ Text nach dem #. Reiner Rechenteil ohne DOM. */
import { cleanRhythms } from './songliste.js';

/* ---------- Teilen per Link: Zustand ⇄ Text nach dem # ----------
   Format: #song=z<Base64url von deflate-raw(JSON)> oder #song=j<Base64url von JSON> (ohne Kompression).
   Entpackt wird immer mit inflateRaw unten, damit Links auch in Browsern ohne DecompressionStream aufgehen. */
export const SHARE_PREFIX='song=';
export const B64U='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function b64uEncode(b){
  let s='';
  for(let i=0;i<b.length;i+=3){
    const n=b[i]<<16|(b[i+1]||0)<<8|(b[i+2]||0);
    s+=B64U[n>>18&63]+B64U[n>>12&63]+(i+1<b.length?B64U[n>>6&63]:'')+(i+2<b.length?B64U[n&63]:'');
  }
  return s;
}
export function b64uDecode(s){
  s=String(s).replace(/[=\s]/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  const out=new Uint8Array(Math.floor(s.length*3/4)); let n=0, bits=0, j=0;
  for(const ch of s){
    const v=B64U.indexOf(ch); if(v<0) throw new Error('Der Link enthält ungültige Zeichen.');
    n=(n<<6|v)&0xffffff; bits+=6;
    if(bits>=8){ bits-=8; out[j++]=n>>bits&255; }
  }
  return out.subarray(0,j);
}
/* Entpacker für rohe Deflate-Daten (RFC 1951), nach dem Vorbild von zlibs puff.c */
export const INF_LB=[], INF_LE=[], INF_DB=[], INF_DE=[];
for(let i=0,b=3;i<29;i++){ const e=i<8||i===28?0:(i>>2)-1; INF_LB.push(i===28?258:b); INF_LE.push(e); b+=1<<e; }
for(let i=0,b=1;i<30;i++){ const e=i<4?0:(i>>1)-1; INF_DB.push(b); INF_DE.push(e); b+=1<<e; }
export function inflateRaw(src, limit=4e6){
  const bad=()=>new Error('Der Link ist unvollständig oder beschädigt.');
  let pos=0, buf=0, cnt=0; const out=[];
  const bits=n=>{ while(cnt<n){ if(pos>=src.length) throw bad(); buf|=src[pos++]<<cnt; cnt+=8; } const v=buf&((1<<n)-1); buf>>>=n; cnt-=n; return v; };
  const table=lens=>{
    const count=new Array(16).fill(0), offs=new Array(16).fill(0), sym=[];
    lens.forEach(l=>count[l]++); count[0]=0;
    for(let i=1;i<16;i++) offs[i]=offs[i-1]+count[i-1];
    lens.forEach((l,s)=>{ if(l) sym[offs[l]++]=s; });
    return {count, sym};
  };
  const decode=h=>{
    let code=0, first=0, idx=0;
    for(let l=1;l<16;l++){
      code|=bits(1); const c=h.count[l];
      if(code-first<c) return h.sym[idx+code-first];
      idx+=c; first=(first+c)<<1; code<<=1;
    }
    throw bad();
  };
  let fixed=null, last;
  do{
    last=bits(1); const type=bits(2);
    if(type===0){
      buf=0; cnt=0;
      if(pos+4>src.length) throw bad();
      const len=src[pos]|src[pos+1]<<8; pos+=4;
      if(pos+len>src.length || out.length+len>limit) throw bad();
      for(let i=0;i<len;i++) out.push(src[pos++]);
      continue;
    }
    if(type===3) throw bad();
    let lit, dist;
    if(type===1){
      fixed=fixed||[table(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8)), table(new Array(30).fill(5))];
      [lit, dist]=fixed;
    } else {
      const hlit=bits(5)+257, hdist=bits(5)+1, hclen=bits(4)+4;
      const cl=new Array(19).fill(0);
      for(let i=0;i<hclen;i++) cl[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]]=bits(3);
      const ch=table(cl), lens=[];
      while(lens.length<hlit+hdist){
        const s=decode(ch);
        if(s<16){ lens.push(s); continue; }
        if(s===16 && !lens.length) throw bad();
        const v=s===16 ? lens[lens.length-1] : 0;
        let r=s===16 ? 3+bits(2) : s===17 ? 3+bits(3) : 11+bits(7);
        while(r--) lens.push(v);
      }
      lit=table(lens.slice(0,hlit)); dist=table(lens.slice(hlit,hlit+hdist));
    }
    for(;;){
      const s=decode(lit);
      if(s<256){ out.push(s); continue; }
      if(s===256) break;
      const i=s-257; if(i>=29) throw bad();
      const len=INF_LB[i]+bits(INF_LE[i]), d=decode(dist);
      if(d>=30) throw bad();
      const back=INF_DB[d]+bits(INF_DE[d]);
      if(back>out.length || out.length+len>limit) throw bad();
      for(let k=0;k<len;k++) out.push(out[out.length-back]);
    }
  } while(!last);
  return Uint8Array.from(out);
}
/* Fremde Daten (Link, Datei, alter Speicher) aufräumen: nur einfache Werte, interne Felder weg, Zahlen begrenzt */
export const TRACK_INTERNAL=['id','parsed','parsedFor','sheet','gp','file','info','warn'];
export function plainFields(x, keep){
  const o={};
  for(const k of Object.keys(x && typeof x==='object' ? x : {})){
    const v=x[k];
    if(!/^\w{1,30}$/.test(k) || !keep(k)) continue;
    if(typeof v==='string') o[k]=v.slice(0, k==='text' || k==='notes' ? 200000 : 300);
    else if(typeof v==='boolean' || (typeof v==='number' && isFinite(v))) o[k]=v;
  }
  return o;
}
export function cleanTrack(x){
  const t=plainFields(x, k=>!TRACK_INTERNAL.includes(k));
  const rh=cleanRhythms(x && x.rhythms); if(rh.length) t.rhythms=rh;
  const int=(v,lo,hi)=>Math.max(lo, Math.min(hi, Math.round(+v)||0));
  t.kind = t.kind==='chords' || t.kind==='notes' ? t.kind : 'text';
  ['name','text','notes','hint','tuningSel','custom','pattern','chordLen'].forEach(k=>{ if(k in t && typeof t[k]!=='string') t[k]=String(t[k]); });
  if(t.kind==='notes') delete t.text; else if(!('text' in t)) t.text='';
  if('capo' in t) t.capo=int(t.capo,0,12);
  if('octave' in t) t.octave=int(t.octave,-36,36);
  if('offset' in t) t.offset=int(t.offset,-64,64);
  if('role' in t && !['auto','rh','lh'].includes(t.role)) t.role='auto';
  if('draft' in t){ if(t.draft===true || t.draft==='true') t.draft=true; else delete t.draft; }
  return t;
}
export function cleanState(d){
  d=d && typeof d==='object' ? d : {};
  return {s:plainFields(d.s, ()=>true), t:(Array.isArray(d.t) ? d.t : []).filter(x=>x && typeof x==='object').slice(0,32).map(cleanTrack)};
}
export function shareBytes(state){ const d=cleanState(state); return new TextEncoder().encode(JSON.stringify({v:1, s:d.s, t:d.t})); }
/* raw: shareBytes(…); z: dieselben Bytes mit deflate-raw gepackt oder null */
export function packShare(raw, z){ return SHARE_PREFIX+(z && z.length<raw.length ? 'z'+b64uEncode(z) : 'j'+b64uEncode(raw)); }
/* Liefert den Zustand, null wenn die Adresse keinen geteilten Song enthält, oder wirft einen Fehler mit Erklärung */
export function decodeShare(hash){
  const h=String(hash||'').replace(/^#/,'');
  if(!h.startsWith(SHARE_PREFIX)) return null;
  const body=h.slice(SHARE_PREFIX.length);
  if(body[0]!=='z' && body[0]!=='j') throw new Error('Unbekanntes Link-Format. Vielleicht hilft es, die Seite neu zu laden.');
  let bytes=b64uDecode(body.slice(1));
  if(body[0]==='z') bytes=inflateRaw(bytes);
  let d;
  try{ d=JSON.parse(new TextDecoder().decode(bytes)); }catch(e){ throw new Error('Der Link ist unvollständig oder beschädigt.'); }
  if(!d || typeof d!=='object' || !Array.isArray(d.t)) throw new Error('Der Link enthält keinen Song.');
  if(d.v>1) throw new Error('Der Link stammt aus einer neueren Version der Seite. Bitte neu laden.');
  return cleanState(d);
}
