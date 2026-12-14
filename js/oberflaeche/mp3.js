/* Bildschirm MP3 → Akkorde und Basslinie (Platzhalter bis Schritt 5) */
import { $, on } from './basis.js';

let file = null;
function show(){
  $('mp3Main').innerHTML = `<h1 id="h-mp3">MP3</h1><p class="mute">${file ? `„${file.name}“ gewählt. ` : ''}Die Erkennung von Akkorden und Basslinie wird gerade eingebaut.</p>
    <div class="weiter between"><button type="button" class="big" data-go="quelle">Zurück zu den Quellen</button></div>`;
}
export function initMp3(){
  on('mp3File', f => { file = f; show(); });
  on('screen', name => { if(name === 'mp3') show(); });
}
