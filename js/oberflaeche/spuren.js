/* Bildschirm Schritt 2: Spuren (an/aus, Hand, Vorhören, Feinheiten, Reihenfolge) */
import { PATTERNS, tuningFromString } from '../kern/index.js';
import { $, escH, setStatus, on, ICON } from './basis.js';
import { app, TUNINGS, render, schedule } from './zustand.js';
import { save } from './speicher.js';
import { previewTrack, playing, stopPlay } from './klang.js';
import { updateKopf, go } from './navigation.js';

let openId = null;   // Spur mit offenen Feinheiten

function srcText(t){
  if(t.kind === 'pdf') return 'Tab-PDF · ' + (t.file || '');
  if(t.kind === 'gp') return 'Guitar Pro · ' + (t.file || '');
  if(t.kind === 'text') return 'Text-Tab (ältere Version)';
  return 'Akkord-Sheet';
}
const HANDS = [['rh', 'Rechts'], ['lh', 'Links'], ['auto', 'Beide'], ['none', 'Nur Text']];
// „Nur Text“ gibt es bei Akkord-Sheets und bei Guitar-Pro-Spuren mit Liedtext: Die Spur spielt dann nicht mit.
const hands = t => HANDS.filter(([v]) => v !== 'none' || t.kind === 'chords' || (t.kind === 'gp' && t.gp && t.gp.lyrics) || t.role === 'none');
const handButtons = t => hands(t).map(([v, l]) => `<button type="button" data-role="${v}" aria-pressed="${t.role === v}" title="${handTitle(t.kind, v)}">${l}</button>`).join('');
const handTitle = (kind, v) => v === 'none' ? (kind === 'chords' ? 'Spielt nicht mit, liefert nur Liedtext und Akkordnamen' : 'Spielt nicht mit, liefert nur den Liedtext')
  : kind === 'chords' ? {rh: 'Nur die Griffe, rechte Hand', lh: 'Nur der Bass, linke Hand', auto: 'Griffe rechts, Bass links'}[v]
  : {rh: 'Alles in die rechte Hand', lh: 'Alles in die linke Hand', auto: 'Nach der Teilung auf beide Hände'}[v];

function feinHtml(t){
  const sel = (f, list, v) => `<select data-f="${f}">${list.map(([a, b]) => `<option value="${escH(a)}"${String(a) === String(v) ? ' selected' : ''}>${escH(b)}</option>`).join('')}</select>`;
  const tab = t.kind === 'pdf' || t.kind === 'text' || t.kind === 'chords';
  const capoNow = t.kind !== 'pdf' && t.capoAuto && t.parsed && t.parsed.capo !== null && t.parsed.capo !== undefined ? t.parsed.capo : t.capo;
  let h = `<label class="feld">Name<input type="text" data-f="name" value="${escH(t.name)}" autocomplete="off"></label>
    <label class="feld">Oktave${sel('octave', [['0', 'Klingend'], ['12', '+1 Oktave'], ['-12', '−1 Oktave'], ['24', '+2 Oktaven'], ['-24', '−2 Oktaven']], t.octave)}</label>
    <label class="feld">Setzt später ein (Takte)<input type="number" data-f="offset" min="-64" max="64" inputmode="numeric" value="${t.offset}"></label>`;
  if(t.kind === 'chords') h += `<label class="feld">Begleitung${sel('pattern', PATTERNS, t.pattern || 'beats')}</label>
    <label class="feld">Akkorddauer${sel('chordLen', [['1', '1 Takt'], ['0.5', '½ Takt'], ['2', '2 Takte']], t.chordLen || '1')}</label>`;
  if(tab) h += `<label class="feld">Stimmung${sel('tuningSel', TUNINGS.map(([v, l]) => [v, v === 'auto' ? (t.kind === 'pdf' ? 'Aus dem PDF (sonst Standard)' : 'Aus dem Text (sonst Standard)') : l]), t.tuningSel)}</label>
    <label class="feld">Capo (Bund)<input type="number" data-f="capo" min="0" max="12" inputmode="numeric" value="${capoNow}"></label>`;
  if(tab && t.tuningSel === 'custom') h += `<label class="feld voll">Eigene Stimmung, tiefste Saite zuerst<input type="text" data-f="custom" value="${escH(t.custom)}" placeholder="z. B. D2 A2 D3 G3 B3 E4" autocomplete="off"></label>`;
  if(t.kind === 'chords') h += `<label class="feld voll">Akkord-Sheet<textarea data-f="text" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" placeholder="z. B.&#10;[Strophe]&#10;Am          F&#10;Liedtext …&#10;| Am | F | C G |">${escH(t.text)}</textarea></label>`;
  if(t.kind === 'text') h += `<label class="feld voll">Tab-Text<textarea data-f="text" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${escH(t.text)}</textarea></label>`;
  h += `<div class="voll row"><button type="button" class="danger" data-a="del">Spur entfernen</button></div>`;
  return h;
}
function trackHtml(t, i){
  const open = openId === t.id, p = playing(), pl = p && p.what === 'track' && p.id === t.id;
  return `<article class="track${t.active ? '' : ' off'}" data-id="${t.id}">
    <div class="track-row">
      <div class="track-id">
        <button type="button" class="grip" data-a="grip" aria-label="Spur ${i + 1}, „${escH(t.name)}“: mit Pfeiltasten verschieben" title="Ziehen zum Umsortieren">${ICON.grip}</button>
        <button type="button" class="switch" role="switch" data-a="active" aria-checked="${t.active}" aria-label="${escH(t.name)} verwenden"><span></span></button>
        <div class="track-name">
          <span class="nm">${escH(t.name)}</span>
          <span class="src">${escH(srcText(t))}</span>
          <span class="info"></span><span class="w" role="status"></span>
        </div>
      </div>
      <div class="track-ctl">
        <div class="seg" role="group" aria-label="Hand für ${escH(t.name)}">${handButtons(t)}</div>
        <button type="button" class="listen" data-a="listen" aria-pressed="${pl}">${pl ? ICON.stop + 'Stopp' : ICON.play + 'Vorhören'}</button>
        <button type="button" class="more" data-a="more" aria-expanded="${open}" aria-controls="fein${t.id}" aria-label="Feinheiten für ${escH(t.name)}" title="Feinheiten">${ICON.regler}</button>
      </div>
    </div>
    <div class="fein" id="fein${t.id}"${open ? '' : ' hidden'}>${open ? feinHtml(t) : ''}</div>
  </article>`;
}
export function renderTracks(){
  const host = $('tracks');
  if(!app.tracks.length){ host.innerHTML = '<p class="leer">Noch keine Spur. Mit „Weitere Quelle“ ein Tab-PDF, eine Guitar-Pro-Datei oder ein Akkord-Sheet dazunehmen.</p>'; return; }
  host.innerHTML = app.tracks.map(trackHtml).join('');
  updateTrackInfo();
}
export function updateTrackInfo(){
  app.tracks.forEach(t => {
    const el = $('tracks').querySelector(`.track[data-id="${t.id}"]`); if(!el) return;
    el.querySelector('.info').textContent = t.info || '';
    el.querySelector('.w').textContent = t.warn || '';
    const seg = el.querySelector('.seg');
    if(seg && seg.children.length !== hands(t).length) seg.innerHTML = handButtons(t);   // Guitar-Pro-Datei erst jetzt gelesen: „Nur Text“ dazu
    el.querySelectorAll('[data-role]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.role === t.role)));
    const c = el.querySelector('[data-f=capo]');
    if(c && t.kind !== 'pdf' && t.capoAuto && t.parsed && document.activeElement !== c) c.value = t.parsed.capo !== null ? t.parsed.capo : t.capo;
  });
}
const byEl = el => { const a = el.closest('.track'); return a ? app.tracks.find(t => t.id === +a.dataset.id) : null; };
function changed(full){ if(full) renderTracks(); render(); save(); }
function move(t, to){
  const i = app.tracks.indexOf(t); if(i < 0 || to < 0 || to >= app.tracks.length || to === i) return false;
  app.tracks.splice(i, 1); app.tracks.splice(to, 0, t);
  return true;
}

export function initSpuren(){
  const host = $('tracks');
  host.addEventListener('click', e => {
    const t = byEl(e.target); if(!t) return;
    const r = e.target.closest('[data-role]');
    if(r){ t.role = r.dataset.role; t.roleTouched = true; updateTrackInfo(); changed(); return; }
    const a = e.target.closest('[data-a]'); if(!a) return;
    const k = a.dataset.a;
    if(k === 'active'){ t.active = !t.active; a.setAttribute('aria-checked', String(t.active)); a.closest('.track').classList.toggle('off', !t.active); changed(); }
    else if(k === 'listen') previewTrack(t);
    else if(k === 'more'){ openId = openId === t.id ? null : t.id; renderTracks(); const f = $('fein' + t.id); if(f && !f.hidden) f.querySelector('input,select,textarea').focus(); else host.querySelector(`.track[data-id="${t.id}"] [data-a=more]`).focus(); }
    else if(k === 'del'){
      const p = playing(); if(p && p.id === t.id) stopPlay();
      app.tracks.splice(app.tracks.indexOf(t), 1); openId = null;
      setStatus(`Spur „${t.name}“ entfernt.`);
      changed(true); updateKopf();
      if(!app.tracks.length) go('quelle');
    }
  });
  const field = (e, typing) => {
    const inp = e.target, f = inp.dataset.f, t = byEl(inp); if(!f || !t) return;
    const isType = f === 'name' || f === 'text' || f === 'custom';
    if(isType !== typing) return;
    if(f === 'capo'){ t.capo = Math.max(0, Math.min(12, parseInt(inp.value, 10) || 0)); t.capoAuto = false; }
    else if(f === 'octave' || f === 'offset') t[f] = parseInt(inp.value, 10) || 0;
    else t[f] = inp.value;
    if(f === 'name'){ const nm = inp.closest('.track').querySelector('.nm'); nm.firstChild.textContent = t.name; save(); return; }
    if(f === 'custom' && !tuningFromString(t.custom)) return;
    if(f === 'tuningSel'){ renderTracks(); render(); save(); return; }
    if(typing){ schedule(); save(); } else changed();
  };
  host.addEventListener('input', e => field(e, true));
  host.addEventListener('change', e => field(e, false));

  // Reihenfolge: am Griff ziehen (Maus, Finger, Stift) oder Pfeiltasten auf dem Griff
  host.addEventListener('keydown', e => {
    if(!e.target.matches('[data-a=grip]') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const t = byEl(e.target), i = app.tracks.indexOf(t);
    if(move(t, i + (e.key === 'ArrowUp' ? -1 : 1))){
      changed(true);
      host.querySelector(`.track[data-id="${t.id}"] [data-a=grip]`).focus();
      setStatus(`„${t.name}“ ist jetzt Spur ${app.tracks.indexOf(t) + 1} von ${app.tracks.length}.`);
    }
  });
  let drag = null;
  host.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-a=grip]'); if(!g || e.button > 0) return;
    const el = g.closest('.track'); drag = {t: byEl(g), el, to: -1, id: e.pointerId};
    try { g.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('drag'); e.preventDefault();
  });
  host.addEventListener('pointermove', e => {
    if(!drag || e.pointerId !== drag.id) return;
    const items = [...host.querySelectorAll('.track')];
    let to = items.length;
    for(let k = 0; k < items.length; k++){ const r = items[k].getBoundingClientRect(); if(e.clientY < r.top + r.height / 2){ to = k; break; } }
    drag.to = to;
    items.forEach((el, k) => el.classList.toggle('over', k === to && el !== drag.el && items[k - 1] !== drag.el));
  });
  const end = e => {
    if(!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    host.querySelectorAll('.track').forEach(el => el.classList.remove('drag', 'over'));
    if(e.type === 'pointercancel' || d.to < 0) return;
    const i = app.tracks.indexOf(d.t), to = d.to > i ? d.to - 1 : d.to;
    if(move(d.t, to)) changed(true);
  };
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);

  on('play', () => { if(!$('s-spuren').hidden) renderListen(); });
  on('render', () => { if(app.needUI){ app.needUI = false; renderTracks(); } else updateTrackInfo(); });
  on('state', () => { openId = null; renderTracks(); });
  on('tracks', renderTracks);
  on('screen', name => { if(name === 'spuren') renderTracks(); });
}
function renderListen(){
  const p = playing();
  $('tracks').querySelectorAll('[data-a=listen]').forEach(b => {
    const t = byEl(b), pl = !!(p && p.what === 'track' && t && p.id === t.id);
    b.setAttribute('aria-pressed', String(pl)); b.innerHTML = pl ? ICON.stop + 'Stopp' : ICON.play + 'Vorhören';
  });
}
