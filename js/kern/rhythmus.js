/* Rhythmus je Takt (Takt im Notenbild antippen). Reiner Rechenteil ohne DOM. */
/* ---------- Rhythmus je Takt (Takt im Notenbild antippen) ---------- */
export const BAR_RHYTHMS=[['auto','Automatisch'],['even','Gleichmäßig'],['8','Achtel'],['16','Sechzehntel'],['3','Triolen']];
/* Fingerabdruck eines Text-Takts aus Breite und Ziffern, damit die Wahl beim Bearbeiten des Tabs am Takt hängen bleibt */
export function barSig(w, ns, s0){
  if(!ns.length) return '';
  const s=w+'|'+ns.map(x=>(x.c0-s0)+'.'+x.str+'.'+x.fret).join(',');
  let h=2166136261;
  for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); }
  return (h>>>0).toString(36);
}
/* Gespeicherte Wahl [{i, sig, r}] → {Taktnummer: Rhythmus}. Zuerst der Takt mit gleichem Inhalt, der i am nächsten ist
   (dann wandert i mit, etwa wenn oben eine Tab-Zeile dazukommt), sonst derselbe Platz (Takt wurde bearbeitet).
   Kaputte oder fremde Einträge werden übergangen. sigs fehlt bei PDF-Spuren: dann zählt nur der Platz. */
export function barRhythmMap(list, sigs){
  const map={}, rest=[];
  for(const en of Array.isArray(list) ? list : []){
    if(!en || !BAR_RHYTHMS.some(x=>x[0]===en.r) || !Number.isInteger(en.i) || en.i<0) continue;
    let k=-1;
    if(en.sig && sigs) sigs.forEach((s,j)=>{ if(s===en.sig && map[j]===undefined && (k<0 || Math.abs(j-en.i)<Math.abs(k-en.i))) k=j; });
    if(k>=0){ map[k]=en.r; en.i=k; } else rest.push(en);
  }
  for(const en of rest) if((!sigs || en.i<sigs.length) && map[en.i]===undefined) map[en.i]=en.r;
  return map;
}
/* Wahl für Takt i setzen. r leer oder gleich der allgemeinen Einstellung: zurücksetzen. */
export function setBarRhythm(list, i, sig, r, global){
  const out=(Array.isArray(list) ? list : []).filter(en=>en && en.i!==i);
  if(r && r!==global && BAR_RHYTHMS.some(x=>x[0]===r)) out.push({i, sig:sig||'', r});
  return out.sort((a,b)=>a.i-b.i);
}
/* Welcher Quelltakt welcher Spur steckt in Takt i des Klaviersatzes? list wie für mergeTracks ({bars, offset}),
   auch nach expandBars: die ausgeschriebenen Kopien behalten src. Nur Takte mit Tönen. → je Takt [{k, src, bar}] */
export function barSources(list, n){
  const out=[];
  for(let i=0;i<n;i++){
    const a=[];
    list.forEach((t,k)=>{ const b=t.bars[i-t.offset]; if(b && b.src!==undefined && b.events.length) a.push({k, src:b.src, bar:b}); });
    out.push(a);
  }
  return out;
}
