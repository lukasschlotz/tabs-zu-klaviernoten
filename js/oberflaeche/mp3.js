/* Bildschirm MP3 → Akkorde und Basslinie (Stufe 1, ohne Spurtrennung).
   Die MP3 wird im Browser entschlüsselt und im Worker ausgewertet (js/mp3/worker.js); sie wird weder gespeichert noch hochgeladen.
   Ergebnis: eine Akkord-Spur (chords) und eine Bass-Spur (notes), beide als Rohentwurf markiert. */
import { packNotes, defaultPattern, BP_SR } from '../kern/index.js';
import { $, escH, setStatus, on, emit, coarse } from './basis.js';
import { app, newTrack, render } from './zustand.js';
import { save } from './speicher.js';
import { baseName } from './dateien.js';
import { nav, updateKopf } from './navigation.js';
import { audioCtx, clickVoice, stopPlay } from './klang.js';

const MAX_MIN = 15;
const S = {file: null, buf: null, phase: 'none', stage: '', p: 0, t0: 0, err: '', a: null, bass: null, bpmNote: '', made: {}, job: 0};
let worker = null, listen = null, taps = [], regridTimer = 0;

export const hasMp3 = () => !!S.file;
const fmtDur = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const fmtMB = b => (b / 1048576).toLocaleString('de-DE', {maximumFractionDigits: 1}) + ' MB';
const madeTrack = k => S.made[k] ? app.tracks.find(t => t.id === S.made[k]) : null;

/* ---------- Lesen: MP3 → AudioBuffer → Mono mit 22,05 kHz ---------- */
function decode(bytes){
  const ac = audioCtx();
  if(!ac) return Promise.reject(new Error('Dieser Browser kann keine Audiodateien lesen.'));
  return new Promise((res, rej) => { const p = ac.decodeAudioData(bytes, res, rej); if(p && p.then) p.then(res, rej); });
}
function toMono22k(buf){
  const n = Math.ceil(buf.duration * BP_SR), Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(1, n, BP_SR), src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination); src.start();
  return new Promise((res, rej) => { ctx.oncomplete = e => res(e.renderedBuffer); const p = ctx.startRendering(); if(p && p.then) p.then(res, rej); })
    .then(b => b.getChannelData(0));
}

/* ---------- Worker ---------- */
function getWorker(){
  if(worker) return worker;
  worker = new Worker(new URL('../mp3/worker.js', import.meta.url), {type: 'module'});
  worker.onmessage = e => onWorker(e.data);
  worker.onerror = e => { e.preventDefault && e.preventDefault(); fail('Die Auswertung ließ sich nicht starten' + (e.message ? ` (${e.message})` : '') + '. Vielleicht ist der Browser zu alt.'); killWorker(); };
  return worker;
}
function killWorker(){ if(worker){ worker.terminate(); worker = null; } }
function fail(msg){ S.phase = 'error'; S.err = msg; show(); }
function onWorker(m){
  if(m.type === 'progress'){ S.stage = m.stage; S.p = m.p; showBusy(); return; }
  if(m.type === 'error'){ fail('Die Auswertung ist fehlgeschlagen: ' + m.msg); return; }
  if(m.type === 'result'){
    const first = S.phase === 'busy';
    S.a = m.a; S.bass = m.bass; S.phase = 'done';
    if(first){ S.bpmNote = 'erkannt'; console.info(`MP3 ausgewertet in ${(m.ms / 1000).toFixed(1)} s (TensorFlow.js: ${m.backend})`); }
    updateMade();
    if(listen) startListen();
    show();
  }
}
async function analyse(){
  if(!S.file) return;
  const job = ++S.job;
  S.phase = 'busy'; S.stage = 'read'; S.p = 0; S.t0 = performance.now(); S.a = null; S.made = {}; show();
  try {
    if(!S.buf){
      const bytes = await S.file.arrayBuffer();
      if(job !== S.job) return;
      S.buf = await decode(bytes);
    }
    if(job !== S.job) return;
    if(S.buf.duration > MAX_MIN * 60) throw new Error(`Die Aufnahme ist ${fmtDur(S.buf.duration)} Minuten lang; es gehen höchstens ${MAX_MIN} Minuten.`);
    const x = await toMono22k(S.buf);
    if(job !== S.job) return;
    getWorker().postMessage({type: 'run', audio: x, bpb: 4}, [x.buffer]);
  } catch (e) {
    if(job !== S.job) return;
    console.error(e);
    fail(/höchstens/.test(e && e.message) ? e.message : 'Die Datei ließ sich nicht lesen. Es gehen MP3, M4A, WAV und andere Audiodateien, die der Browser abspielen kann.');
  }
}
function cancel(){ S.job++; killWorker(); S.phase = 'file'; show(); }
// Tempo, Taktart oder Taktanfang geändert: im Worker neu rechnen (die Tonerkennung bleibt)
function regrid(o, wait){
  clearTimeout(regridTimer);
  regridTimer = setTimeout(() => { if(worker && S.a) worker.postMessage(Object.assign({type: 'regrid', bpm: S.a.bpm, bpb: S.a.bpb, phase: null}, o)); }, wait || 0);
}

/* ---------- Klaviernoten machen ---------- */
function chordProps(){ return {text: S.a.sheet.text, pattern: defaultPattern(S.a.bpm), offset: S.a.sheet.lead}; }
function bassProps(){ return {notes: packNotes(S.bass), parsedFor: null}; }
function songSettings(){
  // Tempo und Taktart des Songs aus der MP3, wenn sonst nichts im Song ist
  if(app.tracks.some(t => t.id !== S.made.chords && t.id !== S.made.bass)) return false;
  $('bpm').value = Math.round(S.a.bpm); $('time').value = S.a.bpb === 3 ? '3/4' : '4/4';
  $('bpm').dispatchEvent(new Event('change')); $('time').dispatchEvent(new Event('change'));
  return true;
}
// Mit Bass-Spur spielen die Akkorde nur rechts (sonst liegt der Bass links doppelt). Hat jemand die Hand von Hand geändert, bleibt sie.
function syncRoles(){
  const c = madeTrack('chords'); if(!c) return;
  const want = madeTrack('bass') ? 'rh' : 'auto';
  if(c.role === S.chordRole){ c.role = want; S.chordRole = want; }
}
function make(kind){
  if(!S.a) return;
  const t = kind === 'chords'
    ? newTrack('chords', Object.assign({name: 'Akkorde (aus MP3)', role: 'auto', roleTouched: true, draft: true}, chordProps()))
    : newTrack('notes', Object.assign({name: 'Bass (aus MP3)', role: 'lh', roleTouched: true, draft: true,
        hint: 'Aus der Aufnahme erkannt: Oktaven und einzelne Töne prüfen.'}, bassProps()));
  app.tracks.push(t); S.made[kind] = t.id;
  if(!$('title').value.trim()) $('title').value = baseName(S.file.name).replace(/\s*\[[\w-]{6,}\]\s*/g, ' ').trim();   // ohne Video-Kennung wie [8jmlWcItwxc]
  if(kind === 'chords') S.chordRole = t.role;
  syncRoles();
  const set = songSettings();
  emit('tracks'); render(); save(); updateKopf();
  setStatus(`Spur „${t.name}“ angelegt${set ? ` · Song-Tempo ${Math.round(S.a.bpm)} BPM, ${S.a.bpb}/4-Takt` : ''}.`);
  show();
}
function undo(kind){
  const t = madeTrack(kind);
  if(t) app.tracks.splice(app.tracks.indexOf(t), 1);
  delete S.made[kind];
  syncRoles();
  emit('tracks'); render(); save(); updateKopf(); show();
}
// Nach neuem Raster die schon angelegten Spuren nachziehen
function updateMade(){
  let n = 0;
  const c = madeTrack('chords'), b = madeTrack('bass');
  if(c){ Object.assign(c, chordProps()); n++; }
  if(b){ Object.assign(b, bassProps()); n++; }
  if(!c) delete S.made.chords;
  if(!b) delete S.made.bass;
  if(n){ songSettings(); render(); save(); emit('tracks'); }
}

/* ---------- Anhören mit Klick (prüft, ob Tempo und Taktanfang sitzen) ---------- */
function stopListen(){
  if(!listen) return;
  clearInterval(listen.iv);
  listen.live.forEach(n => { try { n.stop(); } catch (e) {} });
  try { listen.src.stop(); } catch (e) {}
  listen = null;
}
function startListen(){
  const at = listen ? Math.max(0, listen.ac.currentTime - listen.t0) + listen.from : null;
  stopListen(); stopPlay();
  const ac = audioCtx(); if(!ac || !S.buf || !S.a) return;
  const {beats, bpb, phase: ph} = S.a;
  const from = at !== null ? at : Math.max(0, (beats[ph] || 0) - 0.3);
  const out = ac.createGain(); out.gain.value = 0.7; out.connect(ac.destination);
  const src = ac.createBufferSource(); src.buffer = S.buf; src.connect(ac.destination);
  const t0 = ac.currentTime + 0.08;
  src.start(t0, from);
  listen = {ac, src, t0, from, live: [], next: 0, out};
  while(listen.next < beats.length && beats[listen.next] < from) listen.next++;
  const tick = () => {
    const L = listen; if(!L) return;
    const now = ac.currentTime - L.t0 + L.from;
    while(L.next < beats.length && beats[L.next] < now + 1.2){
      const i = L.next++;
      clickVoice({t: beats[i] - L.from, down: ((i - ph) % bpb + bpb) % bpb === 0}, L.t0, L.out, L.live);
    }
    L.live = L.live.filter(n => n._end > ac.currentTime);
    let bi = beats.findIndex(b => b > now); if(bi < 0) bi = beats.length;
    const bar = Math.floor((bi - 1 - ph) / bpb) + 1;
    const el = $('mp3Pos'); if(el) el.textContent = now < 0 ? '' : bar >= 1 ? `Takt ${bar}` : 'Vorlauf';
    if(now > S.buf.duration){ stopListen(); show(); }
  };
  listen.iv = setInterval(tick, 200); tick();
  src.onended = () => { if(listen && listen.src === src){ stopListen(); show(); } };
}
function tap(){
  const t = performance.now();
  taps = taps.filter(x => t - x < 3000); taps.push(t);
  if(taps.length < 4) { $('mp3Bpm').textContent = `${taps.length} …`; return; }
  const iv = taps.slice(1).map((x, i) => x - taps[i]).sort((a, b) => a - b), med = iv[iv.length >> 1];
  const bpm = Math.max(40, Math.min(240, 60000 / med));
  S.bpmNote = 'angetippt'; S.a.bpm = bpm; showTempo();
  regrid({bpm}, 700);
}

/* ---------- Anzeige ---------- */
const STEPS = [['load', 'Rechenmodell laden'], ['model', 'Töne erkennen'], ['analyse', 'Tempo und Akkorde']];
function stepIdx(){ return S.stage === 'read' || S.stage === 'load' ? 0 : S.stage === 'model' ? 1 : 2; }
function busyHtml(){
  return `<div class="steps3" id="mp3Steps"></div>
    <div class="stack-s"><span class="bar-p" aria-hidden="true"><span id="mp3Bar"></span></span>
    <p id="mp3Prog" class="mute" role="status"></p></div>
    <p class="hint">Lass das Fenster offen und den Bildschirm an: Im Hintergrund rechnet der Browser viel langsamer.${coarse() ? ' Am iPad dauert es länger als am Rechner.' : ''}</p>
    <div class="row"><button type="button" class="big" data-a="cancel">Abbrechen</button></div>`;
}
function showBusy(){
  const st = $('mp3Steps'); if(!st) return;
  const k = stepIdx();
  st.innerHTML = STEPS.map(([, l], i) => `<span class="${i < k ? 'ok' : i === k ? 'cur' : ''}"><b>${i < k ? '✓' : i + 1}</b>${l}</span>`).join('');
  const pct = S.stage === 'model' ? S.p : S.stage === 'notes' || S.stage === 'analyse' ? 1 : 0;
  $('mp3Bar').style.width = Math.round(pct * 100) + '%';
  const el = (performance.now() - S.t0) / 1000;
  let txt = S.stage === 'read' ? 'MP3 wird gelesen …' : S.stage === 'load' ? 'Rechenmodell wird geladen (etwa 2,6 MB, nur beim ersten Mal) …'
    : S.stage === 'model' ? `Töne erkennen: ${Math.round(S.p * 100)} %` : S.stage === 'notes' ? 'Basslinie heraussuchen …' : 'Tempo, Takt und Akkorde …';
  if(S.stage === 'model' && S.p > 0.08){ const rest = Math.max(1, Math.round(el / S.p * (1 - S.p))); txt += ` · noch etwa ${rest} s`; }
  $('mp3Prog').textContent = txt;
}
function tempoHtml(){
  const a = S.a;
  return `<section class="card mp3-tempo" aria-label="Tempo und Takt">
    <div class="mp3-bpm"><span class="opt-t">Tempo</span><b id="mp3Bpm">${Math.round(a.bpm)} BPM</b><span class="hint" id="mp3BpmNote"></span></div>
    <div class="row-s"><button type="button" class="sq" data-a="slower" aria-label="Tempo langsamer">−</button><button type="button" class="sq" data-a="faster" aria-label="Tempo schneller">+</button></div>
    <div class="row-s"><button type="button" data-a="half">Halbes Tempo</button><button type="button" data-a="double">Doppeltes Tempo</button></div>
    <button type="button" class="big mp3-tap" data-a="tap">Antippen</button>
    <div class="row-s"><span class="mute small">Taktart</span><div class="seg" role="group" aria-label="Taktart">
      <button type="button" data-a="bpb" data-v="4" aria-pressed="${a.bpb === 4}">4/4</button><button type="button" data-a="bpb" data-v="3" aria-pressed="${a.bpb === 3}">3/4</button></div></div>
    <div class="row-s"><span class="mute small">Taktanfang</span><button type="button" class="sq" data-a="early" aria-label="Takt einen Schlag früher beginnen">‹</button><button type="button" class="sq" data-a="late" aria-label="Takt einen Schlag später beginnen">›</button></div>
    <div class="row mp3-hear"><button type="button" class="big tog" data-a="listen" aria-pressed="${!!listen}">${listen ? 'Anhören stoppen' : 'Mit Klick anhören'}</button>
      <span class="mute" id="mp3Pos" aria-live="off"></span></div>
    <p class="hint mp3-wide">Beim Anhören klickt jeder Schlag mit, der erste im Takt höher. Läuft der Klick neben der Musik, Tempo ändern oder antippen; liegt der hohe Klick nicht auf der Eins, den Taktanfang verschieben. Tonart etwa ${escH(a.key.name)} · ${a.sheet.bars.length} Takte.</p>
  </section>`;
}
function showTempo(){
  if(!S.a || !$('mp3Bpm')) return;
  $('mp3Bpm').textContent = `${Math.round(S.a.bpm)} BPM`;
  const alt = S.a.tempoAlt && S.bpmNote === 'erkannt' ? S.a.tempoAlt.filter(v => Math.abs(v - S.a.bpm) > 1) : [];
  $('mp3BpmNote').textContent = S.bpmNote + (alt.length ? ` (auch ${Math.round(alt[0])} BPM möglich)` : '');
}
function rowHtml(kind, title, desc, extra){
  const t = madeTrack(kind);
  return `<div class="stem${t ? ' done' : ''}">
    <div class="stem-t"><b>${title}<span class="vorschlag">Vorschlag</span></b><span class="mute small">${desc}</span>${extra || ''}</div>
    ${t ? `<div class="row"><span class="mp3-ok">✓ Spur „${escH(t.name)}“ angelegt</span><button type="button" data-a="undo" data-k="${kind}">Rückgängig</button></div>`
      : `<button type="button" class="pri big" data-a="make" data-k="${kind}">Klaviernoten machen</button>`}
  </div>`;
}
function resultHtml(){
  const a = S.a, names = new Set(a.sheet.bars.join(' ').split(' ').filter(Boolean));
  const pre = a.sheet.text.split('\n').slice(0, 3).join('\n');
  const n = Object.keys(S.made).length;
  return `<div class="draft-box"><strong class="warn">Rohentwurf:</strong> Aus einer Aufnahme erkannte Akkorde und Töne sind nie ganz richtig. Rechne mit falschen Akkorden, Oktavsprüngen im Bass und schiefem Rhythmus und prüfe mit dem Ohr. Das Akkord-Sheet lässt sich in Schritt 2 unter „Feinheiten“ korrigieren.</div>
    ${tempoHtml()}
    <section class="stack-s" aria-label="Was daraus werden kann">
      ${rowHtml('chords', 'Akkorde (ganzer Song)', `Begleitung für beide Hände · ${a.sheet.bars.length} Takte · ${names.size} verschiedene Akkorde`,
        pre ? `<pre class="mp3-sheet">${escH(pre)}${a.sheet.text.split('\n').length > 3 ? '\n…' : ''}</pre>` : '')}
      ${rowHtml('bass', 'Bass', `Basslinie für die linke Hand · ${S.bass.length} Töne · Oktaven prüfen`)}
      <div class="stem later"><div class="stem-t"><b>Gesangsmelodie</b><span class="mute small">Kommt später: Dafür muss die Seite die Stimme erst vom Rest der Aufnahme trennen.</span></div></div>
    </section>
    <div class="weiter between"><button type="button" class="big" data-a="pick">Andere MP3</button>
      <div class="row"><span class="mute">${n ? `${n} ${n === 1 ? 'Spur' : 'Spuren'} angelegt` : 'Noch keine Spur angelegt'}</span>
      <button type="button" class="pri big" data-go="spuren"${app.tracks.length ? '' : ' disabled'}>Weiter zu den Spuren</button></div></div>`;
}
function show(){
  const m = $('mp3Main'); if(!m) return;
  const f = S.file, head = (h, p) => `<a class="btn back" href="#quelle" data-go="quelle"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>Quellen</a>
    <div class="lead"><h1 id="h-mp3">${h}</h1><p>${p}</p></div>`;
  const fileRow = f ? `<div class="card between"><div class="stem-t"><b>${escH(f.name)}</b><span class="mute small">${S.buf ? fmtDur(S.buf.duration) + ' Minuten · ' : ''}${fmtMB(f.size)}</span></div>
    ${S.phase === 'busy' ? '' : '<button type="button" data-a="pick">Andere Datei</button>'}</div>` : '';
  let h;
  if(S.phase === 'done' && S.a) h = head(`Akkorde und Bass aus „${escH(f.name.replace(/\.[^.]+$/, ''))}“`, 'Prüf das Tempo mit dem Ohr und mach dann aus dem, was gespielt werden soll, Klaviernoten.') + resultHtml();
  else if(!f) h = head('MP3 auswerten', 'Aus einer Aufnahme erkennt die Seite Tempo, Akkorde und die Basslinie. Die MP3 bleibt auf deinem Gerät: Sie wird nicht hochgeladen und nicht gespeichert.')
    + `<div class="row"><button type="button" class="pri big" data-a="pick">MP3 wählen</button></div>
       <p class="hint">Es gehen MP3, M4A, WAV und andere Audiodateien, die der Browser abspielen kann, bis ${MAX_MIN} Minuten.</p>`;
  else h = head('MP3 auswerten', 'Aus einer Aufnahme erkennt die Seite Tempo, Akkorde und die Basslinie. Die MP3 bleibt auf deinem Gerät: Sie wird nicht hochgeladen und nicht gespeichert.')
    + fileRow + (S.phase === 'busy' ? busyHtml()
      : (S.phase === 'error' ? `<p class="warn" role="alert">${escH(S.err)}</p>` : '')
        + `<p class="hint">Beim ersten Mal lädt die Seite ein Rechenmodell (etwa 2,6 MB) von dieser Seite; danach geht es auch ohne Internet. Ein Song von drei Minuten braucht am Rechner etwa eine halbe Minute${coarse() ? ', am iPad länger' : ''}.</p>
         <div class="row"><button type="button" class="pri big" data-a="run">${S.phase === 'error' ? 'Noch einmal versuchen' : 'Auswerten'}</button></div>`);
  m.innerHTML = h;
  if(S.phase === 'busy') showBusy();
  showTempo();
}

export function initMp3(){
  on('mp3File', f => {
    stopListen(); S.job++;
    if(S.phase === 'busy') killWorker();
    else if(worker) worker.postMessage({type: 'clear'});
    Object.assign(S, {file: f, buf: null, phase: 'file', a: null, bass: null, made: {}, err: '', chordRole: null});
    analyse();   // die Wahl der Datei ist der Auftrag
  });
  on('beforeOpen', () => {
    stopListen(); S.job++;
    if(S.phase === 'busy') killWorker(); else if(worker) worker.postMessage({type: 'clear'});
    Object.assign(S, {file: null, buf: null, phase: 'none', a: null, bass: null, made: {}, err: '', chordRole: null});
  });
  on('screen', name => { if(name === 'mp3') show(); else stopListen(); });
  on('tracks', () => { if(nav.cur === 'mp3' && S.phase === 'done'){ const before = Object.keys(S.made).length; updateMadeIds(); if(Object.keys(S.made).length !== before) show(); } });
  $('mp3Main').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if(!b || b.disabled) return;
    const a = b.dataset.a, A = S.a;
    if(a === 'pick') $('fileMp3').click();
    else if(a === 'run') analyse();
    else if(a === 'cancel') cancel();
    else if(a === 'make') make(b.dataset.k);
    else if(a === 'undo') undo(b.dataset.k);
    else if(a === 'listen'){ if(listen){ stopListen(); } else startListen(); show(); }
    else if(a === 'tap') tap();
    else if(!A) return;
    else if(a === 'slower' || a === 'faster'){ A.bpm = Math.round(A.bpm) + (a === 'faster' ? 1 : -1); S.bpmNote = 'von Hand geändert'; showTempo(); regrid({bpm: A.bpm}, 500); }
    else if(a === 'half' || a === 'double'){ const v = a === 'half' ? A.bpm / 2 : A.bpm * 2; if(v < 30 || v > 300) return; A.bpm = v; S.bpmNote = 'von Hand geändert'; showTempo(); regrid({bpm: v}); }
    else if(a === 'bpb'){ const v = +b.dataset.v; if(v !== A.bpb) regrid({bpb: v}); }
    else if(a === 'early' || a === 'late') regrid({phase: A.phase0 + (a === 'late' ? 1 : -1)});
  });
}
// Spur in Schritt 2 entfernt: nicht mehr als angelegt zeigen
function updateMadeIds(){ for(const k of Object.keys(S.made)) if(!madeTrack(k)) delete S.made[k]; }
