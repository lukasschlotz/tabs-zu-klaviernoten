/* Der offene Song: Spuren, Einstellungen, Umrechnen in den Klaviersatz. Die Bildschirme hören auf das Ereignis 'render'. */
import { parseTextTab, textBars, parseChordSheet, chordBars, tuneShift, PATTERNS, tuningFromString, tuningFromLetters, tuningText,
  defaultTuning, pdfBars, barRhythmMap, barSources, mergeTracks, pianoMode, detectKey, transposeChords, expandBars, normState, EXAMPLE,
  unpackNotes } from '../kern/index.js';
import { $, emit } from './basis.js';

export const app = {
  tracks: [], seq: 0,
  lastScore: null,   // {bars, fifths, o} nach dem letzten Umrechnen
  barSrc: [],        // je Takt im Notenbild: Quelltakte von Text- und PDF-Spuren (für Rhythmus je Takt)
  note: '',          // Zusatz zur nächsten Meldung
  summary: '',       // „2 Spuren → 40 Takte …“
  needUI: false      // eine Spur hat ihre Art gewechselt (Text → Akkorde): Spurliste neu aufbauen
};

export const TUNINGS = [['auto','Automatisch'],['E2 A2 D3 G3 B3 E4','Standard E A D G H E'],['D2 A2 D3 G3 B3 E4','Drop D'],
  ['D#2 G#2 C#3 F#3 A#3 D#4','Halbton tiefer (Eb)'],['D2 G2 C3 F3 A3 D4','Ganzton tiefer (D)'],['C#2 G#2 C#3 F#3 A#3 D#4','Drop C#'],['C2 G2 C3 F3 A3 D4','Drop C'],
  ['B1 F#2 B2 E3 G#3 C#4','Drop B'],['D2 A2 D3 G3 A3 D4','DADGAD'],['D2 G2 D3 G3 B3 D4','Open G'],['B1 E2 A2 D3 G3 B3 E4','7-Saiter H E A D G H E'],
  ['E1 A1 D2 G2','Bass 4-Saiter'],['D1 A1 D2 G2','Bass Drop D'],['B0 E1 A1 D2 G2','Bass 5-Saiter'],['custom','Eigene …']];
export const KIND_NAME = {pdf: 'Tab-PDF', gp: 'Guitar Pro', chords: 'Akkord-Sheet', text: 'Text-Tab', notes: 'MP3'};

export function newTrack(kind, props){
  return Object.assign({id: ++app.seq, kind, name: 'Gitarre', text: '', tuningSel: 'auto', custom: 'E2 A2 D3 G3 B3 E4', capo: 0, capoAuto: true,
    octave: 0, offset: 0, role: 'auto', roleTouched: false, active: true, info: '', warn: '', pattern: 'beats', chordLen: '1'}, props);
}
function textTuning(t){
  if(t.tuningSel === 'custom') return tuningFromString(t.custom);
  if(t.tuningSel !== 'auto') return tuningFromString(t.tuningSel);
  const P = t.parsed;
  if(P.tuningLetters){ const tu = tuningFromLetters(P.tuningLetters); if(tu) return tu; }
  if(P.tuningNamed) return tuningFromString(P.tuningNamed);
  return null;
}
const shiftOct = (bars, oct) => !oct ? bars : bars.map(b => Object.assign({}, b, {events: b.events.map(e => Object.assign({}, e,
  {midi: e.midi.map(m => m + oct), tied: (e.tied || []).map(m => m + oct)}))}));

/* Takte einer Spur (ohne Versatz). Setzt nebenbei t.info und t.warn für die Spurliste. */
export function trackBars(t, o){
  if(t.missing){ t.info = ''; t.warn = t.missing; return []; }   // gespeicherte Datei noch nicht (wieder) gelesen
  if(t.kind === 'chords'){
    if(t.parsedFor !== t.text){ t.parsed = parseTextTab(t.text); t.sheet = parseChordSheet(t.text); t.parsedFor = t.text; }
    const P = t.parsed, tu = textTuning(t), capo = t.capoAuto && P.capo !== null ? P.capo : t.capo, shift = capo + tuneShift(tu);
    const r = chordBars(t.sheet, o, {len: +t.chordLen || 1, pattern: t.pattern || 'beats', shift, octave: t.octave, role: t.role, maxN: o.maxNotes});
    const pat = (PATTERNS.find(p => p[0] === t.pattern) || PATTERNS[1])[1].replace(/ \(.*\)$/, '');
    t.info = t.sheet.count ? `${t.sheet.count} Akkorde · ${r.bars.length} ${r.bars.length === 1 ? 'Takt' : 'Takte'} · Begleitung „${pat}“${shift ? ` · klingt ${shift > 0 ? '+' : '−'}${Math.abs(shift)} Halbtöne (Capo/Stimmung)` : ''}` : '';
    t.warn = !t.text.trim() ? 'Noch keine Akkorde. Unter „Feinheiten“ das Akkord-Sheet einfügen.' : !t.sheet.count ? 'Keine Akkorde erkannt. Akkordnamen sollten in eigenen Zeilen stehen, z. B. „Am   F   C   G“.' :
      r.unknown ? `${r.unknown} unbekannte Akkordnamen übersprungen.` : '';
    return r.bars;
  }
  if(t.kind === 'text'){
    if(t.parsedFor !== t.text){ t.parsed = parseTextTab(t.text); t.parsedFor = t.text; }
    const P = t.parsed;
    // Kein Tab, aber Akkorde: die Spur wird zur Akkord-Spur
    if(!P.systems.length && t.text.trim()){
      const sh = parseChordSheet(t.text);
      if(sh.count >= 2){
        t.kind = 'chords'; t.parsedFor = null; if(t.example || /^Gitarre( \d+)?$/.test(t.name)) t.name = 'Akkorde'; t.example = false;
        if(!t.roleTouched) t.role = 'auto';
        app.needUI = true; app.note = ` Kein Tab gefunden, aber ${sh.count} Akkorde: Spur „${t.name}“ macht daraus jetzt eine Klavierbegleitung.`;
        return trackBars(t, o);
      }
    }
    if(!t.roleTouched){ const n = P.systems[0] ? P.systems[0].n : 6; t.role = (n <= 5 || /bass/i.test(t.name)) ? 'lh' : 'auto'; }
    const tu = textTuning(t);
    const capo = t.capoAuto && P.capo !== null ? P.capo : t.capo;
    const r = textBars(P, {tuning: tu, capo, octave: t.octave, rhythms: t.rhythms}, o);
    const ft = r.meta.firstTun;
    const src = t.tuningSel !== 'auto' ? 'gewählt' : ft && ft.src === 'given' ? 'aus dem Text' : ft && ft.src === 'labels' ? 'aus den Saitennamen' : 'Standard';
    t.info = P.systems.length ? `${P.systems.length} ${P.systems.length === 1 ? 'Tab-Zeile' : 'Tab-Zeilen'} · ${r.bars.length} ${r.bars.length === 1 ? 'Takt' : 'Takte'} · ${r.meta.notes} Töne · Stimmung ${ft ? tuningText(ft.tun) : ''} (${src})${capo ? ` · Capo ${capo}${t.capoAuto && P.capo !== null ? ' (aus dem Text)' : ''}` : ''}` : '';
    t.warn = !t.text.trim() ? 'Der Tab-Text ist leer.' : !P.systems.length ? 'Keine Tab-Zeilen erkannt. Es braucht 4 bis 8 untereinander stehende Saitenzeilen wie e|--3--|.' :
      r.meta.noBars ? `Keine Taktstriche gefunden: je ${r.meta.cpb} Zeichen = 1 Takt (unter „Mehr Einstellungen“ → „Rhythmus“ änderbar).` : '';
    if(t.example && t.text === EXAMPLE) t.warn = 'Beispiel-Riff aus der früheren Version.';
    return r.bars;
  }
  if(t.kind === 'pdf'){
    let tu = null;
    if(t.tuningSel === 'custom') tu = tuningFromString(t.custom);
    else if(t.tuningSel !== 'auto') tu = tuningFromString(t.tuningSel);
    else if(t.parsed.tuningLetters) tu = tuningFromLetters(t.parsed.tuningLetters);
    const bars = pdfBars(t.parsed, tu, t.capo, t.octave, o.B, o.rhythm, barRhythmMap(t.rhythms));
    const ns = t.parsed.staves[0] ? t.parsed.staves[0].nStrings : 6;
    const notes = bars.reduce((a, b) => a + b.events.reduce((c, e) => c + e.midi.length, 0), 0);
    const nz = t.parsed.staves.length;
    t.info = `${nz} ${nz === 1 ? 'Tab-Zeile' : 'Tab-Zeilen'} · ${bars.length} ${bars.length === 1 ? 'Takt' : 'Takte'} · ${notes} Töne · Stimmung ${tuningText(tu || defaultTuning(ns))}${tu ? '' : ' (Standard)'}`;
    t.warn = '';
    return bars;
  }
  if(t.kind === 'notes'){
    const key = (t.notes || '') + '|' + o.ts.num + '/' + o.ts.den;
    if(t.parsedFor !== key){ t.parsed = unpackNotes(t.notes || '', o.ts); t.parsedFor = key; }
    const bars = t.parsed.bars;
    t.info = `${bars.length} Takte · ${t.parsed.count} Töne · aus der Aufnahme erkannt`;
    t.warn = t.hint || '';
    return shiftOct(bars, t.octave);
  }
  const g = t.gp;
  t.info = `${g.bars.length} ${g.bars.length === 1 ? 'Takt' : 'Takte'} · ${g.notes} Töne${g.tuning.length ? ` · Stimmung ${tuningText(g.tuning)}` : ''}${g.capo ? ` · Capo ${g.capo}` : ''} · Rhythmus aus der Datei`;
  t.warn = '';
  return shiftOct(g.bars, t.octave);
}

/* Einstellungen, die zum Song gehören (Felder unter „Mehr Einstellungen“) */
export const OPT_IDS = ['time','rhythm','key','transpose','split','perLine','maxNotes','maxSpan','repeats','chords','sections','cpb','pm','pmPedal','pmLh','pmBlock'];
export function opts(){
  const tv = $('time').value; const [num, den] = (tv === 'auto' ? '4/4' : tv).split('/').map(Number);
  return {ts: {num, den}, B: num * 4 / den, split: +$('split').value, perLine: $('perLine').value, rhythm: $('rhythm').value, key: $('key').value,
    transpose: +$('transpose').value, maxNotes: +$('maxNotes').value, maxSpan: +$('maxSpan').value, repeats: $('repeats').value,
    chords: $('chords').value === '1', sections: $('sections').value === '1', cpb: +$('cpb').value};
}
export function pianoOpts(){
  return $('pm').value === '1' ? {pedal: $('pmPedal').value, lh: $('pmLh').value, block: $('pmBlock').value === '1'} : null;
}
export function bpmNow(){ return Math.max(30, Math.min(300, +$('bpm').value || 96)); }
export const songTitle = () => $('title').value.trim();

/* ---------- Zustand eines Songs: {s:{title, bpm, Optionen …}, t:[Spuren]} ---------- */
// Songliste, Sicherungsdatei und Teilen nutzen dieselben zwei Funktionen; die Form ist seit Version 1 gleich.
export function getState(){
  const s = {title: $('title').value, bpm: $('bpm').value}; OPT_IDS.forEach(id => s[id] = $(id).value);
  const t = app.tracks.map(x => x.kind === 'text' || x.kind === 'chords'
    ? {kind: x.kind, pattern: x.pattern, chordLen: x.chordLen, name: x.name, text: x.text, tuningSel: x.tuningSel, custom: x.custom, capo: x.capo, capoAuto: x.capoAuto,
        octave: x.octave, offset: x.offset, role: x.role, roleTouched: x.roleTouched, active: x.active, example: !!x.example}
    : x.kind === 'notes'
    ? {kind: 'notes', name: x.name, notes: x.notes || '', octave: x.octave, offset: x.offset, role: x.role, roleTouched: x.roleTouched, active: x.active}
    : {kind: x.kind, name: x.name, file: x.file || '', fileId: x.fileId || '', part: x.part || 0, tuningSel: x.tuningSel, custom: x.custom, capo: x.capo,
        octave: x.octave, offset: x.offset, role: x.role, roleTouched: x.roleTouched, active: x.active});
  app.tracks.forEach((x, k) => {
    // Rhythmus-Wahl je Takt (Text- und PDF-Spuren) und Rohentwurf-Marke gehören zum Song
    if(Array.isArray(x.rhythms) && x.rhythms.length) t[k].rhythms = x.rhythms.map(en => ({i: en.i, sig: en.sig || '', r: en.r}));
    if(x.draft){ t[k].draft = true; if(x.hint) t[k].hint = x.hint; }
  });
  return {s, t};
}
// Fehlende Werte bekommen die Voreinstellung der Seite. Guitar-Pro- und PDF-Spuren bleiben leer, bis loadFiles() ihre Datei gelesen hat.
export const FILE_READING = t => `„${t.file}“ wird gelesen …`;
export const FILE_GONE = t => `„${t.file}“ ist nicht im Browser gespeichert (zu groß oder Speicher voll). Bitte die Datei in Schritt 1 neu laden, die Einstellungen der Spur bleiben.`;
export function setState(d){
  d = normState(d) || {s: {}, t: []};
  OPT_IDS.forEach(id => { const el = $(id), v = d.s[id], ok = v !== undefined && [...el.options].some(o => o.value === v);
    el.value = ok ? v : ([...el.options].find(o => o.defaultSelected) || el.options[0]).value; });
  $('title').value = d.s.title || '';
  $('bpm').value = d.s.bpm || $('bpm').defaultValue;
  app.tracks = d.t.map(x => newTrack(x.kind, x.kind === 'gp' || x.kind === 'pdf' ? Object.assign({}, x, {missing: x.fileId ? FILE_READING(x) : FILE_GONE(x)}) : x));
  app.lastScore = null;
  emit('state');
}

/* ---------- Umrechnen ---------- */
let timer = null;
export function schedule(){ clearTimeout(timer); timer = setTimeout(render, 350); }
export function render(){
  clearTimeout(timer);
  emit('beforeRender');
  let err = null;
  try {
    const o = opts(), pm = pianoOpts();
    const act = app.tracks.filter(t => t.active);
    const list = act.map(t => { let bars = trackBars(t, o); if(o.repeats === 'expand') bars = expandBars(bars); return {bars, role: t.role, offset: t.offset}; });
    app.tracks.filter(t => !t.active).forEach(t => { try { trackBars(t, o); } catch (e) {} });
    app.lastScore = null; app.barSrc = []; app.summary = '';
    if(act.length){
      const {bars, inN, outN} = mergeTracks(list, o);
      app.barSrc = barSources(list, bars.length).map(a => a.map(x => Object.assign(x, {t: act[x.k]})).filter(x => x.t.kind === 'text' || x.t.kind === 'pdf'));
      if(pm) pianoMode(bars, o, pm);
      const all = bars.flatMap(b => [...b.hands.rh, ...b.hands.lh].flatMap(e => e.midi));
      if(all.length){
        const fifths = o.key === 'auto' ? detectKey(all) : +o.key;
        transposeChords(bars, o.transpose, fifths);
        app.lastScore = {bars, fifths, o};
        const dropped = inN - outN;
        app.summary = `${act.length} ${act.length === 1 ? 'Spur' : 'Spuren'} → ${bars.length} Takte, ${outN} Töne im Klaviersatz` + (dropped > 0 ? ` (${dropped} doppelte oder unspielbare Töne weggelassen).` : '.');
      } else app.summary = 'Noch keine Töne erkannt.';
    } else app.summary = app.tracks.length ? 'Alle Spuren sind ausgeschaltet.' : '';
  } catch (e) { console.error(e); err = e; app.lastScore = null; app.summary = 'Fehler beim Umrechnen: ' + (e && e.message || e); }
  emit('render', {err});
}
