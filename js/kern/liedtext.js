/* Liedtext: aus Akkord-Sheets (Textzeile unter der Akkordzeile) und Guitar-Pro-Dateien.
   Im Takt steht er als lyrics: [{on, text, v}], v = Strophe (0 = erste, fehlt bei einer einzigen). Reiner Rechenteil ohne DOM. */

/* Kann die Zeile Liedtext sein? Tab-Zeilen (e|--3--) und reine Zeichen- oder Zahlenzeilen nicht. */
export function lyricLike(line){
  const s=String(line||'').trim();
  return /\p{L}{2,}/u.test(s) && !/-{3,}/.test(s) && !s.includes('|');
}
/* Textzeile an den Spalten der Akkorde darüber teilen. Text vor dem ersten Akkord gehört zum ersten.
   Steht ein Akkord mitten im Wort, kommt das ganze Wort zu ihm; nur wenn das nicht geht
   (zwei Akkorde über einem Wort), wird geteilt und bekommt einen Trennstrich. */
export function splitLyric(line, cols){
  const s=String(line||''), L=ch=>/\p{L}/u.test(ch||'');
  const at=cols.map(c=>c);
  for(let i=1;i<at.length;i++){
    let c=at[i];
    while(c>at[i-1]+1 && L(s[c-1]) && L(s[c])) c--;
    if(!(L(s[c-1]) && L(s[c]))) at[i]=c;
  }
  return at.map((c,i)=>{
    const a=i ? c : 0, e=i<at.length-1 ? at[i+1] : s.length;
    let f=s.slice(a, Math.max(a,e)).trim().replace(/\s+/g,' ');
    if(f && i<at.length-1 && L(s[e-1]) && L(s[e])) f+='-';
    return f;
  });
}
/* Liedtext eines Takts beim n-ten Durchlauf (0 = erster): Hat der Takt mehrere Strophen, gilt die passende, sonst bleibt alles. */
export function lyricsFor(bar, pass){
  const L=(bar && bar.lyrics) || [];
  if(!L.some(l=>l.v)) return L;
  return L.filter(l=>(l.v||0)===pass).map(l=>({on:l.on, text:l.text}));
}
/* Silbenart für MusicXML: Silben mit Trennstrich am Ende gehen weiter. list: Liedtext in Spielreihenfolge. */
export function syllables(list){
  const open={};
  return list.map(l=>{
    const v=l.v||0, more=/-$/.test(l.text), text=l.text.replace(/-+$/,'') || l.text;
    const syl=more ? (open[v] ? 'middle' : 'begin') : (open[v] ? 'end' : 'single');
    open[v]=more;
    return {text, syl};
  });
}
