/* Songliste und Sicherungsdatei. Reiner Rechenteil ohne DOM. */
import { BAR_RHYTHMS } from './rhythmus.js';

/* ---------- Songliste und Sicherungsdatei ---------- */
// Ein Song ist ein Zustand {s:Einstellungen, t:Spuren}, dieselbe Form wie der frühere Einzelstand tabklavier.v1.
export const BACKUP_APP='tabs-zu-klaviernoten';
export const TRACK_KINDS=['text','chords','gp','pdf'];
export const STATE_TYPES={kind:'string', name:'string', text:'string', pattern:'string', chordLen:'string', tuningSel:'string', custom:'string', role:'string',
  file:'string', fileId:'string', capo:'number', octave:'number', offset:'number', part:'number', capoAuto:'boolean', roleTouched:'boolean', active:'boolean', example:'boolean'};
export const STATE_SKIP=['id','parsedFor','info','warn','missing'];   // Laufzeitwerte, nie aus Speicher oder Datei übernehmen
export const plainVal=v=>typeof v==='string' || typeof v==='boolean' || (typeof v==='number' && isFinite(v));
/* Gespeicherten oder geladenen Zustand prüfen: nur einfache Werte, bekannte Felder mit passendem Typ. null, wenn unbrauchbar. */
export function normState(d){
  if(!d || typeof d!=='object' || !d.s || typeof d.s!=='object') return null;
  const s={};
  for(const k of Object.keys(d.s)){ const v=d.s[k]; if(typeof v==='string' || (typeof v==='number' && isFinite(v))) s[k]=String(v); }
  const t=[];
  for(const x of Array.isArray(d.t) ? d.t : []){
    if(!x || typeof x!=='object' || !TRACK_KINDS.includes(x.kind)) continue;
    const y={};
    for(const k of Object.keys(x)){
      const v=x[k], want=STATE_TYPES[k];
      if(k==='rhythms'){ const r=cleanRhythms(v); if(r.length) y.rhythms=r; continue; }
      if(want ? typeof v===want && plainVal(v) : /^[a-zA-Z]\w{0,30}$/.test(k) && !STATE_SKIP.includes(k) && plainVal(v)) y[k]=v;
    }
    t.push(y);
  }
  return {s, t};
}
// Rhythmus-Wahl je Takt: nur {i, sig, r} mit bekannten Werten, höchstens 2000 Einträge
export function cleanRhythms(v){
  if(!Array.isArray(v)) return [];
  return v.filter(en=>en && typeof en==='object' && Number.isInteger(en.i) && en.i>=0 && en.i<100000 && BAR_RHYTHMS.some(x=>x[0]===en.r))
    .slice(0,2000).map(en=>({i:en.i, sig: typeof en.sig==='string' && /^[0-9a-z]{0,13}$/.test(en.sig) ? en.sig : '', r:en.r}));
}
export function songName(state){
  const t=state && state.s && typeof state.s.title==='string' ? state.s.title.trim() : '';
  return t || 'Ohne Titel';
}
export function cleanSongs(list){
  const out=[], seen=new Set();
  for(const x of Array.isArray(list) ? list : []){
    if(!x || typeof x.id!=='string' || !/^[\w-]{1,40}$/.test(x.id) || seen.has(x.id)) continue;
    const state=normState(x.state); if(!state) continue;
    seen.add(x.id);
    const e={id:x.id, changed:Math.max(0, +x.changed||0)}, moved=Math.max(0, +x.moved||0);
    if(moved) e.moved=moved;
    if(typeof x.folder==='string' && FOLDER_ID.test(x.folder)) e.folder=x.folder;
    e.state=state; out.push(e);
  }
  return out;
}
/* Löschmarken {s:{Song: Zeit}, f:{Ordner: Zeit}} für den gemeinsamen Speicher (abgleich.js); mit now fallen alte weg */
export const GONE_KEEP=400*864e5;   // gut ein Jahr
export function cleanGone(g, now){
  const one=m=>{
    const out={};
    if(m && typeof m==='object' && !Array.isArray(m)) for(const k of Object.keys(m)){
      const v=Math.round(+m[k]);
      if(/^[\w-]{1,41}$/.test(k) && v>0 && (!now || now-v<GONE_KEEP)) out[k]=v;
    }
    return out;
  };
  return {s:one(g && g.s), f:one(g && g.f)};
}
/* Songliste aus dem Speicher (tabklavier.songs) lesen */
export function readLib(raw){
  let d=null; try{ d=JSON.parse(raw||'null'); }catch(e){ return null; }
  if(!d || typeof d!=='object' || !Array.isArray(d.songs)) return null;
  const folders=cleanFolders(d.folders), songs=fixFolders(cleanSongs(d.songs), folders);
  return {v:1, cur: songs.some(x=>x.id===d.cur) ? d.cur : songs.length ? songs[0].id : null, songs, folders,
    dir: folders.some(f=>f.id===d.dir) ? d.dir : '', sort: d.sort==='recent' ? 'recent' : 'name', gone: cleanGone(d.gone)};
}
/* Alten Einzelstand (tabklavier.v1) als ersten Song übernehmen */
export function migrateLegacy(raw, now, id){
  let d=null; try{ d=JSON.parse(raw||'null'); }catch(e){ return null; }
  const state=normState(d); if(!state) return null;
  return {v:1, cur:id, songs:[{id, changed:now, state}], folders:[], dir:'', sort:'name', gone:{s:{}, f:{}}};
}
/* Sicherungsdatei: alle Songs, dazu die gespeicherten Guitar-Pro- und PDF-Dateien (Base64) und die Ordner.
   Ältere Fassungen der Seite lesen sie auch: folders und folder übergehen sie. */
export function makeBackup(songs, files, now, folders){
  return {app:BACKUP_APP, format:1, exported:new Date(now).toISOString(),
    songs:songs.map(x=>Object.assign({id:x.id, name:songName(x.state), changed:x.changed}, x.moved ? {moved:x.moved} : {}, x.folder ? {folder:x.folder} : {}, {state:x.state})),
    files:files||{}, folders:folders||[]};
}
export function readBackup(d){
  if(!d || d.app!==BACKUP_APP || !Array.isArray(d.songs)) throw new Error('Das ist keine Sicherung von „Tabs zu Klaviernoten“.');
  if(+d.format>1) throw new Error('Die Sicherung stammt aus einer neueren Fassung der Seite. Bitte die Seite neu laden und noch einmal versuchen.');
  const files={};
  if(d.files && typeof d.files==='object')
    for(const k of Object.keys(d.files)) if(/^f[\w-]{1,40}$/.test(k) && typeof d.files[k]==='string' && /^[A-Za-z0-9+/]*={0,2}$/.test(d.files[k])) files[k]=d.files[k];
  const folders=cleanFolders(d.folders);
  return {songs:fixFolders(cleanSongs(d.songs), folders), files, folders};
}
/* Von zwei Fassungen eines Eintrags: c liefert den Inhalt (neueres changed), p den Ort im Ordner (neueres moved), wie beim
   gemeinsamen Speicher. Ältere Dateien kennen moved nicht und haben beim Verschieben changed erhöht: Ist moved gleich, gilt
   deshalb der Ort der Fassung, deren Inhalt gewinnt. Bei Gleichstand bleibt die vorhandene Fassung (y). */
const newer=(x, y)=>{ const c=x.changed>y.changed ? x : y, a=x.moved||0, b=y.moved||0; return {c, p:a===b ? c : a>b ? x : y}; };
/* Geladene Songs einordnen: neue dazu, bei gleicher Kennung Inhalt und Ordner je aus der neueren Fassung */
export function mergeSongs(songs, incoming){
  const out=songs.slice(); let added=0, updated=0, kept=0;
  for(const x of incoming){
    const i=out.findIndex(y=>y.id===x.id);
    if(i<0){ out.push(x); added++; continue; }
    const y=out[i], {c, p}=newer(x, y);
    const z=Object.assign({id:y.id, changed:c.changed}, p.moved ? {moved:p.moved} : {}, p.folder ? {folder:p.folder} : {}, {state:c.state});
    if(JSON.stringify(z.state)!==JSON.stringify(y.state) || (z.folder||'')!==(y.folder||'')){ out[i]=z; updated++; } else kept++;
  }
  return {songs:out, added, updated, kept};
}
/* ---------- Ordner ----------
   Ein Ordner ist {id:'d…', name, parent, changed, moved?}; parent ist '' (oben) oder ein anderer Ordner. Ein Song merkt sich
   seinen Ordner in folder (fehlt = oben). Kennung und Zeitstempel je Eintrag, damit sich Stände abgleichen lassen:
   changed ist die letzte Änderung am Inhalt (Name, Titel, Spuren), moved das letzte Verschieben (folder, parent). */
export const FOLDER_ID=/^d[\w-]{1,40}$/;
export function cleanFolders(list){
  const out=[], seen=new Set();
  for(const x of Array.isArray(list) ? list : []){
    if(!x || typeof x.id!=='string' || !FOLDER_ID.test(x.id) || seen.has(x.id)) continue;
    const name=typeof x.name==='string' ? x.name.replace(/\s+/g,' ').trim().slice(0,80) : '';
    seen.add(x.id);
    const f={id:x.id, name:name||'Ordner', parent:typeof x.parent==='string' ? x.parent : '', changed:Math.max(0, +x.changed||0)}, moved=Math.max(0, +x.moved||0);
    if(moved) f.moved=moved;
    out.push(f);
  }
  const byId=new Map(out.map(f=>[f.id,f]));
  for(const f of out) if(f.parent && !byId.has(f.parent)) f.parent='';
  for(const f of out){   // kein Ordner darf in sich selbst liegen; ein Kreis wird bei einem seiner eigenen Ordner aufgelöst
    const up=new Set([f.id]);
    for(let p=f.parent; p; p=byId.get(p).parent){ if(up.has(p)){ if(p===f.id) f.parent=''; break; } up.add(p); }
  }
  return out;
}
/* Songs, deren Ordner es nicht (mehr) gibt, liegen oben */
export function fixFolders(songs, folders){
  const ids=new Set(folders.map(f=>f.id));
  return songs.map(x=>x.folder && !ids.has(x.folder) ? withFolder(x,'') : x);
}
export function withFolder(x, folder){
  const o=Object.assign({}, x); if(folder) o.folder=folder; else delete o.folder; return o;
}
export const byName=(a,b)=>a.localeCompare(b,'de',{numeric:true, sensitivity:'base'});
/* Weg von oben bis zum Ordner: [oberster, …, Ordner] */
export function folderPath(folders, id){
  const byId=new Map(folders.map(f=>[f.id,f])), path=[];
  for(let f=byId.get(id); f && path.length<64; f=byId.get(f.parent)) path.unshift(f);
  return path;
}
/* Alle Ordner als Baum in Lesereihenfolge: [{f, depth}] */
export function folderTree(folders){
  const out=[], walk=(p,d)=>folders.filter(f=>f.parent===p).sort((a,b)=>byName(a.name,b.name)).forEach(f=>{ out.push({f, depth:d}); walk(f.id, d+1); });
  walk('', 0);
  return out;
}
/* Kennungen des Ordners und aller Unterordner */
export function folderAndBelow(folders, id){
  const ids=new Set([id]); let grew=true;
  while(grew){ grew=false; for(const f of folders) if(ids.has(f.parent) && !ids.has(f.id)){ ids.add(f.id); grew=true; } }
  return ids;
}
/* Ordner löschen: Songs und Unterordner rutschen eine Ebene nach oben, nichts geht verloren. Das zählt als Verschieben (moved),
   nicht als Änderung: Was ein anderes Gerät inzwischen an diesen Songs geändert hat, bleibt beim Abgleich erhalten. */
export function removeFolder(folders, songs, id, now){
  const f=folders.find(x=>x.id===id); if(!f) return {folders, songs};
  return {folders:folders.filter(x=>x.id!==id).map(x=>x.parent===id ? Object.assign({}, x, {parent:f.parent, moved:now}) : x),
    songs:songs.map(x=>x.folder===id ? Object.assign(withFolder(x, f.parent), {moved:now}) : x)};
}
/* Ordner aus einer Datei einordnen: neue dazu, bei gleicher Kennung Name und Ort je aus der neueren Fassung */
export function mergeFolders(folders, incoming){
  const out=folders.slice();
  for(const x of incoming){
    const i=out.findIndex(y=>y.id===x.id); if(i<0){ out.push(x); continue; }
    const {c, p}=newer(x, out[i]);
    out[i]=Object.assign({id:out[i].id, name:c.name, parent:p.parent, changed:c.changed}, p.moved ? {moved:p.moved} : {});
  }
  return cleanFolders(out);
}
/* Suche über alle Songs: Titel enthält alle Wörter, ohne Rücksicht auf Groß/klein und Akzente */
export function findSongs(songs, query){
  const norm=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const words=norm(query||'').split(/\s+/).filter(Boolean);
  if(!words.length) return [];
  return songs.filter(x=>{ const n=norm(songName(x.state)); return words.every(w=>n.includes(w)); });
}
export function fileRefs(songs){
  const r=new Set(); songs.forEach(x=>x.state.t.forEach(t=>{ if(t.fileId) r.add(t.fileId); })); return r;
}
/* Kennung einer Datei aus ihrem Inhalt (FNV-1a), damit gleiche Dateien nur einmal gespeichert werden */
export function fileId(bytes){
  let h=0x811c9dc5;
  for(let i=0;i<bytes.length;i++){ h^=bytes[i]; h=Math.imul(h,0x01000193)>>>0; }
  return 'f'+h.toString(36)+'-'+bytes.length.toString(36);
}
export function b64enc(bytes){
  let s=''; for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode.apply(null, bytes.subarray(i,i+0x8000));
  return btoa(s);
}
export function b64dec(str){
  const s=atob(str), out=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++) out[i]=s.charCodeAt(i);
  return out;
}
/* „heute, 14:32“, „gestern, 9:05“ oder „03.11.2026“ */
export function whenText(ts, now){
  if(!ts) return '';
  const d=new Date(ts), n=new Date(now), p=v=>String(v).padStart(2,'0');
  const day=x=>new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff=Math.round((day(n)-day(d))/864e5), hm=`${d.getHours()}:${p(d.getMinutes())}`;
  return diff===0 ? `heute, ${hm}` : diff===1 ? `gestern, ${hm}` : `${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()}`;
}
