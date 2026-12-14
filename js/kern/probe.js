/* Probenmodus: Seiten und Notengröße. Reiner Rechenteil ohne DOM. */
/* ---------- Probenmodus: Seiten und Notengröße ---------- */
// blocks: [{top, height}] von oben nach unten (Titel, Notenzeilen), H: Seitenhöhe.
// Ergebnis: Seiten [{y, first}] mit oberem Rand y und dem ersten Block der Seite.
// Eine Seite nimmt nur ganze Blöcke auf; nur ein Block, der allein höher als H ist, wird geteilt.
export function pageBreaks(blocks, H){
  const pages=[{y:0, first:0}];
  if(!(H>0)) return pages;
  let y=0, n=0;
  blocks.forEach((b,i)=>{
    const bot=b.top+b.height;
    if(n && bot-y>H+0.5){ y=b.top; pages.push({y, first:i}); n=0; }
    n++;
    while(bot-y>H+0.5){ y+=H; pages.push({y, first:i}); }
  });
  return pages;
}
// Seite, auf der die Höhe y beginnt (z. B. der obere Rand einer Notenzeile)
export function pageAt(pages, y){ let p=0; pages.forEach((pg,i)=>{ if(pg.y<=y+0.5) p=i; }); return p; }
export const ZOOMS=[0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.3];
// nächste Stufe zu z, dann dir Stufen weiter (dir 0: nur runden)
export function zoomStep(z, dir){
  let k=0; ZOOMS.forEach((v,i)=>{ if(Math.abs(v-z)<Math.abs(ZOOMS[k]-z)) k=i; });
  return ZOOMS[Math.max(0, Math.min(ZOOMS.length-1, k+(dir||0)))];
}
