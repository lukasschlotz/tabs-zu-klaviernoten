// Aufruf: node tests/run.js   (ohne Abhängigkeiten; Guitar-Pro-Tests nutzen lib/alphaTab.min.js)
import * as A from './harness.js';
import { DIGITS } from '../js/kern/ziffern.js';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const __dirname = fileURLToPath(new URL('.', import.meta.url));

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').join('\n     ')); }
}
function eq(actual, expected, what = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${what}\n  erwartet: ${b}\n  erhalten: ${a}`);
}

const O = { ts: { num: 4, den: 4 }, B: 4, split: 60, rhythm: 'auto', transpose: 0, maxNotes: 4, maxSpan: 12, cpb: 0 };
const num = v => +v.toFixed(3);
const ev = e => `${num(e.on)}:${e.midi.map(A.noteName).join('+') || 'r'}/${num(e.dur)}${e.tied && e.tied.length ? '~' : ''}`;
const bar = b => b.events.map(ev).join(' ');
const hand = h => h.map(ev).join(' ');
function bars(txt, tk = {}, oo = {}) {
  const P = A.parseTextTab(txt);
  return { P, r: A.textBars(P, Object.assign({ tuning: null, capo: P.capo || 0, octave: 0 }, tk), Object.assign({}, O, oo)) };
}

/* ---------- Text-Tabs ---------- */
test('Beispiel: Systeme, Stimmung, Rhythmus, Wiederholungen, Abschnitte', () => {
  const { P, r } = bars(A.EXAMPLE);
  eq(P.systems.length, 3, 'Systeme');
  eq(r.bars.length, 9, 'Takte');
  eq(r.meta.firstTun.tun.map(A.noteName).join(' '), 'E2 A2 D3 G3 H3 E4', 'Stimmung');
  eq(bar(r.bars[0]), '0:E2/0.5 0.5:H2/0.5 1:E3/0.5 1.5:G3/0.5 2:H3/0.5 2.5:G3/0.5 3:E3/0.5 3.5:H2/0.5');
  eq(bar(r.bars[4]), '0:H4/1 1:G4/0.5 1.5:E4/0.5 2:H4/1 3:G4/0.5 3.5:D5/0.5');
  eq(bar(r.bars[8]), '0:E2+H2+E3+G3+H3+E4/4');
  eq([r.bars[0].label, r.bars[4].label, r.bars[8].label], ['Intro', 'Strophe', 'Schluss'], 'Abschnitte');
  eq([r.bars[0].repStart, r.bars[3].repEnd, r.bars[3].times, r.bars[7].times], [true, true, 2, 2], 'Wiederholungen');
  eq(r.bars[1].chords, [{ on: 0, text: 'Cmaj7' }], 'Akkord');
});

test('Ultimate-Guitar-Tags, Tuning-Zeile und Capo', () => {
  const { P, r } = bars(`Tuning: Eb Ab Db Gb Bb Eb
Capo: 2nd fret
[Verse 1]
[tab]   [ch]Am[/ch]      [ch]F[/ch]
e|-------0-------|-------1-------|
B|-----1---1-----|-----1---1-----|
G|---2-------2---|---2-------2---|
D|-2-------------|-3-------------|
A|---------------|---------------|
E|---------------|---------------|[/tab]
`);
  eq(P.tuningLetters, ['Eb', 'Ab', 'Db', 'Gb', 'Bb', 'Eb'], 'Stimmung aus dem Text');
  eq(P.capo, 2, 'Capo');
  eq(bar(r.bars[0]), '0:F#3/0.5 0.5:H3/0.5 1:D4/0.5 1.5:F#4/0.5 2:D4/0.5 2.5:H3/1.5');
  eq(r.bars[0].label, 'Verse 1');
  eq(r.bars[0].chords.map(c => c.on + c.text), ['0Am', '2F']);
});

test('Drop-C-Saitennamen, PM-Zeile wird ignoriert', () => {
  const { r } = bars(`PM-------------|
D|-----------------|-----------------|
A|-----------------|-----------------|
F|-----------------|-----------------|
C|-----------------|-----------------|
G|-0-0-3-0-5-0-3-0-|-12-10-12-10-7---|
D|-0-0-3-0-5-0-3-0-|-12-10-12-10-7---|`);
  eq(r.meta.firstTun.tun.map(A.noteName).join(' '), 'D2 G2 C3 F3 A3 D4');
  eq(bar(r.bars[0]), '0:D2+G2/0.5 0.5:D2+G2/0.5 1:F2+A#2/0.5 1.5:D2+G2/0.5 2:G2+C3/0.5 2.5:D2+G2/0.5 3:F2+A#2/0.5 3.5:D2+G2/0.5');
});

test('Ohne Saitennamen und ohne Taktstriche', () => {
  const { r } = bars(`
-----------------------------------0-----
---------1---------------1-----1---------
-------0---0-----------0---0-------------
-----2-------2-------2-------------------
---3---------------3---------------------
-----------------------------------------
`);
  eq(r.meta.noBars, true);
  eq(r.bars.map(bar), ['0:C3/0.5 0.5:E3/0.5 1:G3/0.5 1.5:C4/0.5 2:G3/0.5 2.5:E3/1.5',
    '0:C3/0.5 0.5:E3/0.5 1:G3/0.5 1.5:C4/0.5 2:G3/1 3:C4/1', '0:E4/4']);
});

test('Bass mit 4 Saiten', () => {
  const { r } = bars(`G|----------------|----------------|
D|----------------|----------------|
A|----------------|--3--3--5--5----|
E|--0--0--3--3----|----------------|`);
  eq(r.bars.map(bar), ['0:E1/1 1:E1/1 2:G1/1 3:G1/1', '0:C2/1 1:C2/1 2:D2/1 3:D2/1']);
});

test('Wiederholungspunkte, Flageolett, gebundener Ton', () => {
  const { r } = bars(`e||*-----------------*||-<12>------------|
B||------------------||-----------------|
G||*--5h7p5---(5)----*||-----------------|
D||*--------7-------*||-----------------|
A||------------------||-----------------|
E||------------------||-----------------|`);
  eq(r.bars[0].repStart, true);
  eq(bar(r.bars[0]), '0:C4/0.5 0.5:D4/0.5 1:C4/0.5 1.5:A3/1 2.5:C4/1.5~');
  eq(bar(r.bars[1]), '0:E5/4');
});

test('Zwei Systeme ohne Leerzeile, „repeat 3x“', () => {
  const { P, r } = bars(`e|---0---|
B|---1---|
G|---0---|
D|---2---|
A|---3---|
E|-------|
e|---3---|
B|---0---|
G|---0---|
D|---0---|
A|---2---|
E|---3---|
repeat 3x`);
  eq(P.systems.length, 2);
  eq(r.bars[1].times, 3);
});

test('7-Saiter', () => {
  const { r } = bars(`e|-------|
B|-------|
G|-------|
D|-------|
A|-------|
E|-------|
B|-0-0-0-|`);
  eq(bar(r.bars[0]), '0:H1/1 1:H1/1 2:H1/2');
});

test('Unsauberer Tab: Akkorde über PM-Zeile, Half Step Down, x4', () => {
  const { P, r } = bars(`Tuning: Half Step Down
[Pre-Chorus]
     C5           G5
PM------|  PM----|
e|----------------|-------------------|
B|----------------|-------------------|
G|----------------|-------------------|
D|--10-10-10-10---|-5--5--5--5-7b9-7--|
A|--10-10-10-10---|-5--5--5--5--------|
E|--8--8--8--8----|-3--3--3--3--------|
x4`, { tuning: null });
  eq(r.bars.map(b => b.chords.map(c => c.text).join()), ['C5', 'G5'], 'Akkorde');
  eq(r.bars[0].events.map(e => e.on), [0, 1, 2, 3], 'Viertel im ersten Takt');
  eq(r.bars[1].times, 4, 'x4');
});

/* ---------- Zusammenführen, Wiederholungen, Tonart, MusicXML ---------- */
test('Zusammenführen zum Klaviersatz', () => {
  const { r } = bars(A.EXAMPLE);
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], Object.assign({}, O, { repeats: 'signs', chords: true, sections: true }));
  eq([m.bars.length, m.inN, m.outN], [9, 61, 59]);
  eq(hand(m.bars[0].hands.lh), '0:E2/0.5 0.5:H2/0.5 1:E3/0.5 1.5:G3/0.5 2:H3/0.5 2.5:G3/0.5 3:E3/0.5 3.5:H2/0.5');
  eq(hand(m.bars[8].hands.rh), '0:E4/4');
  eq(hand(m.bars[8].hands.lh), '0:E2+H2+E3/4');
  eq(A.playOrder(m.bars).join(','), '0,1,2,3,0,1,2,3,4,5,6,7,4,5,6,7,8', 'Spielreihenfolge');
  eq(A.detectKey(m.bars.flatMap(b => [...b.hands.rh, ...b.hands.lh].flatMap(e => e.midi))), 1, 'Tonart G-Dur/e-Moll');
});

test('Wiederholung mit 1. und 2. Ende', () => {
  const alt = [{ repStart: true }, {}, { alt: 1, repEnd: true, times: 2 }, { alt: 2 }, {}, { repEnd: true, times: 3 }];
  eq(A.playOrder(alt).join(','), '0,1,2,0,1,3,4,5,4,5,4,5');
});

test('MusicXML ist wohlgeformt und enthält Wiederholungen', () => {
  const { r } = bars(A.EXAMPLE);
  const o = Object.assign({}, O, { repeats: 'signs', chords: true, sections: true });
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], o);
  const xml = A.buildMusicXML({ bars: m.bars, fifths: 1, o }, 'Test & <Titel>');
  if (!xml.includes('Test &amp; &lt;Titel&gt;')) throw new Error('Titel nicht maskiert');
  if (!xml.includes('<repeat direction="forward"/>') || !xml.includes('<repeat direction="backward"/>')) throw new Error('Wiederholung fehlt');
  require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'tabklavier-test.musicxml'), xml);
});

/* ---------- Akkordnamen transponieren ---------- */
test('Akkordnamen: Grundton, Basston, Schreibweise nach Tonart', () => {
  const t = A.transposeChord;
  eq(t('G/B', 2, 3), 'A/C#', 'G/B +2 in A-Dur');
  eq(t('Am7', -2, -2), 'Gm7', 'Am7 −2 in B-Dur');
  eq(t('C', 1, -5), 'Db', 'C +1 mit b-Vorzeichen');
  eq(t('C', 1, 2), 'C#', 'C +1 mit #-Vorzeichen');
  eq(t('Bb5', 2, 0), 'C5', 'englisches Bb');
  eq(t('Cadd9', 2, 2), 'Dadd9');
  eq(t('Eb', 0, 3), 'Eb', 'ohne Transponieren unverändert');
  eq(t('H7', 1, 0), 'C7', 'deutsche Schreibweise');
  eq(t('Hm', -1, -2), 'Bm', 'deutsches B = Bb');
  eq(t('N.C.', 3, 0), 'N.C.', 'kein Akkord bleibt stehen');
});

test('Transponieren verschiebt Akkordnamen im Klaviersatz', () => {
  const { r } = bars(A.EXAMPLE);
  const o = Object.assign({}, O, { transpose: 2, repeats: 'signs', chords: true });
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], o);
  A.transposeChords(m.bars, 2, 3);
  eq(m.bars.slice(0, 4).map(b => b.chords[0].text), ['F#m', 'Dmaj7', 'A', 'E']);
  eq(r.bars[0].chords[0].text, 'Em', 'Original bleibt unverändert');
});

/* ---------- Triolen ---------- */
test('Notenwerte mit Triolen', () => {
  const f = (d, on) => A.splitDur(d, on).map(p => p[1] + (p[2] ? '.' : '') + (p[3] ? 't' : ''));
  eq(f(1 / 3), ['8t']);
  eq(f(2 / 3), ['qt']);
  eq(f(1 / 6), ['16t']);
  eq(f(4 / 3, 0), ['q', '8t'], 'auf der Zählzeit erst gerade Werte');
  eq(f(4 / 3, 2 / 3), ['8t', 'q'], 'auf einer Triolenposition erst die Triole');
  eq(f(1.5), ['q.']);
  eq(f(3.5), ['h.', '8']);
});

test('Pausen in Triolen', () => {
  const p = (a, b) => A.restParts(a, b, 4).map(x => num(x.on) + '/' + num(x.dur));
  eq(p(1 / 3, 2 / 3), ['0.333/0.333']);
  eq(p(0, 2 / 3), ['0/0.333', '0.333/0.333']);
  eq(p(2 / 3, 4), ['0.667/0.333', '1/1', '2/2']);
  eq(p(1, 4), ['1/1', '2/2'], 'gerade Pausen wie bisher');
});

test('Text-Tab: 12 gleichmäßige Anschläge im 4/4 werden Achteltriolen', () => {
  const { r } = bars(`e|-------------------------|
B|-------------------------|
G|-------------------------|
D|-------------------------|
A|-------------------------|
E|-0-0-0-0-0-0-0-0-0-0-0-0-|`);
  eq(r.bars[0].events.map(e => num(e.on)), [0, 0.333, 0.667, 1, 1.333, 1.667, 2, 2.333, 2.667, 3, 3.333, 3.667]);
});

test('Text-Tab mit Raster „Triolen / Shuffle“', () => {
  const { r } = bars(`e|-------------------------|
B|-------------------------|
G|-------------------------|
D|-------------------------|
A|-------------------------|
E|-0---0-0---0-0---0-0---0-|`, {}, { rhythm: '3' });
  eq(bar(r.bars[0]), '0:E2/0.667 0.667:E2/0.333 1:E2/0.667 1.667:E2/0.333 2:E2/0.667 2.667:E2/0.333 3:E2/0.667 3.667:E2/0.333');
});

test('6/8 bekommt keine Triolen', () => {
  const { r } = bars(`e|-------------------|
B|-------------------|
G|-------------------|
D|-------------------|
A|-------------------|
E|-0-0-0-0-0-0-------|`, {}, { ts: { num: 6, den: 8 }, B: 3 });
  eq(r.bars[0].events.map(e => num(e.on)), [0, 0.5, 1, 1.5, 2, 2.5]);
});

/* ---------- Rhythmus je Takt ---------- */
const SHUF = (n = 2) => `e|${'-------------------------|'.repeat(n)}
B|${'-------------------------|'.repeat(n)}
G|${'-------------------------|'.repeat(n)}
D|${'-------------------------|'.repeat(n)}
A|${'-------------------------|'.repeat(n)}
E|${'-0---0-0---0-0---0-0---0-|'.repeat(n)}`;
const ons = b => b.events.map(e => num(e.on)).join(' ');

test('Rhythmus je Takt übersteuert das Raster nur in diesem Takt', () => {
  const P = A.parseTextTab(SHUF());
  const tk = { tuning: null, capo: 0, octave: 0 };
  const r0 = A.textBars(P, tk, O);
  eq(r0.bars.map(ons), ['0 0.667 1 1.667 2 2.667 3 3.667', '0 0.667 1 1.667 2 2.667 3 3.667'], 'automatisch: Shuffle');
  eq(r0.bars.map(b => [b.src, b.rhythm]), [[0, undefined], [1, undefined]], 'Quelltakt, ohne eigene Wahl');
  const r1 = A.textBars(P, Object.assign({ rhythms: [{ i: 1, r: '16' }] }, tk), O);
  eq(r1.bars.map(ons), ['0 0.667 1 1.667 2 2.667 3 3.667', '0 0.75 1 1.75 2 2.75 3 3.75'], 'Takt 2 Sechzehntel');
  eq(r1.bars[1].rhythm, '16');
  const r2 = A.textBars(P, Object.assign({ rhythms: [{ i: 0, r: 'even' }] }, tk), Object.assign({}, O, { rhythm: '16' }));
  eq(r2.bars.map(ons), ['0 0.5 1 1.5 2 2.5 3 3.5', '0 0.75 1 1.75 2 2.75 3 3.75'], 'Takt 1 gleichmäßig, Rest nach Menü');
  const r3 = A.textBars(P, Object.assign({ rhythms: [{ i: 0, r: '3' }] }, tk), Object.assign({}, O, { rhythm: '8' }));
  eq(ons(r3.bars[0]), '0 0.667 1 1.667 2 2.667 3 3.667', 'Triolen gegen Achtel-Menü');
});

test('Rhythmus je Takt: Wahl wandert mit dem Takt, wenn sich der Tab ändert', () => {
  const sys = (row) => `e|-----------------|\nB|-----------------|\nG|-----------------|\nD|-----------------|\nA|-----------------|\nE|${row}|`;
  const a = '-0---0---0---0---', b = '-3-3-3-3-3-3-3-3-', c = '-5-------5-------';
  const tk = { tuning: null, capo: 0, octave: 0 };
  const before = A.textBars(A.parseTextTab(sys(a) + '\n\n' + sys(b)), tk, O);
  const list = A.setBarRhythm([], 1, before.bars[1].sig, '3', 'auto');
  eq(list, [{ i: 1, sig: before.bars[1].sig, r: '3' }]);
  // Oben kommt eine Tab-Zeile dazu: Takt b steht jetzt an Stelle 2
  const after = A.textBars(A.parseTextTab(sys(c) + '\n\n' + sys(a) + '\n\n' + sys(b)), Object.assign({ rhythms: list }, tk), O);
  eq(after.bars.map(x => x.rhythm || '-'), ['-', '-', '3'], 'Wahl folgt dem Inhalt');
  eq(list[0].i, 2, 'gespeicherte Stelle nachgezogen');
  // Takt b selbst wird geändert (Ziffer korrigiert): Wahl bleibt an ihrem Platz
  const edited = A.textBars(A.parseTextTab(sys(c) + '\n\n' + sys(a) + '\n\n' + sys('-3-3-3-3-3-3-3-5-')), Object.assign({ rhythms: list }, tk), O);
  eq(edited.bars.map(x => x.rhythm || '-'), ['-', '-', '3']);
});

test('Rhythmus je Takt: Zuordnung und alte oder kaputte Speicherstände', () => {
  const M = A.barRhythmMap;
  eq(M(undefined, ['a', 'b']), {}, 'alter Speicherstand ohne Feld');
  eq(M('Unsinn', ['a']), {}, 'kein Array');
  eq(M([null, { i: 0, r: 'xyz' }, { i: -1, r: '8' }, { i: 1.5, r: '8' }, { r: '8' }], ['a', 'b']), {}, 'ungültige Einträge');
  eq(M([{ i: 5, r: '8' }], ['a', 'b']), {}, 'Takt gibt es nicht mehr');
  eq(M([{ i: 1, sig: 'x', r: '8' }], ['a', 'b']), { 1: '8' }, 'Inhalt unbekannt: gleicher Platz');
  eq(M([{ i: 3, sig: 'q', r: '16' }], ['q', 'z', 'z', 'z', 'z', 'q']), { 5: '16' }, 'nächster Takt mit gleichem Inhalt');
  eq(M([{ i: 0, sig: 'gone', r: '8' }, { i: 2, sig: 'b', r: '3' }], ['b', 'c', 'd']), { 0: '3' }, 'Inhaltstreffer schlägt Platz');
  eq(M([{ i: 1, r: '16' }]), { 1: '16' }, 'PDF: nur der Platz');
  const S = A.setBarRhythm;
  eq(S(undefined, 2, 's', '8', 'auto'), [{ i: 2, sig: 's', r: '8' }], 'neu');
  eq(S([{ i: 2, sig: 's', r: '8' }, { i: 0, sig: 't', r: '3' }], 2, 's', '16', 'auto'), [{ i: 0, sig: 't', r: '3' }, { i: 2, sig: 's', r: '16' }], 'ersetzen');
  eq(S([{ i: 2, sig: 's', r: '8' }], 2, 's', '', 'auto'), [], 'zurücksetzen');
  eq(S([{ i: 2, sig: 's', r: '8' }], 2, 's', 'auto', 'auto'), [], 'gleich der allgemeinen Einstellung = zurücksetzen');
  eq(S([], 2, 's', 'quatsch', 'auto'), [], 'unbekannter Rhythmus');
});

test('Rhythmus je Takt: Quelltakt nach Wiederholungen, Ausschreiben und Versatz', () => {
  const P = A.parseTextTab(A.EXAMPLE);
  const r = A.textBars(P, { tuning: null, capo: 0, octave: 0, rhythms: [{ i: 1, r: '16' }] }, O);
  const signs = A.barSources([{ bars: r.bars, offset: 0 }], r.bars.length);
  eq(signs.map(a => a.map(x => x.src).join()).join(' '), '0 1 2 3 4 5 6 7 8', 'Wiederholungszeichen: jeder Takt einmal');
  const ex = A.expandBars(r.bars);
  const exp = A.barSources([{ bars: ex, offset: 0 }], ex.length);
  eq(exp.map(a => a[0].src).join(','), A.playOrder(r.bars).join(','), 'ausgeschrieben: Quelltakt wie Spielreihenfolge');
  eq(exp.map((a, i) => a[0].bar.rhythm ? i : -1).filter(i => i >= 0), [1, 5], 'Wahl gilt in beiden Durchgängen');
  // Zweite Spur zwei Takte später, Takt ohne Töne zählt nicht
  const two = [{ bars: r.bars, offset: 0 }, { bars: [{ events: [], src: 0 }, { events: [{ on: 0 }], src: 1 }], offset: 2 }];
  const s2 = A.barSources(two, 9);
  eq([s2[2].map(x => x.k + ':' + x.src).join(), s2[3].map(x => x.k + ':' + x.src).join()], ['0:2', '0:3,1:1']);
  eq(A.barSources([{ bars: [{ events: [{ on: 0 }] }], offset: 0 }], 1), [[]], 'Spuren ohne Quelltakt (Akkorde, Guitar Pro) bleiben außen vor');
});

let AT = null;
try { AT = require('../lib/alphaTab.min.js'); } catch (e) { console.log('     (alphaTab nicht ladbar, Guitar-Pro-Tests übersprungen: ' + e.message + ')'); }
function gpFromTex(tex) {
  const s = new AT.Settings(), imp = new AT.importer.AlphaTexImporter();
  imp.initFromString(tex, s);
  return new AT.exporter.Gp7Exporter().export(imp.readScore(), s);
}
if (AT) test('Guitar Pro: Triolen bleiben Triolen, auch im MusicXML', () => {
  const res = A.readGp(gpFromTex('.\n\\track "Gitarre"\n\\staff {tabs}\n:8 0.6{tu 3} 2.5{tu 3} 2.4{tu 3} :4 0.3 :2 0.2'), AT);
  const b = res.tracks[0].bars[0];
  eq(b.events.map(e => num(e.on) + '/' + num(e.dur)), ['0/0.333', '0.333/0.333', '0.667/0.333', '1/1', '2/2']);
  const o = Object.assign({}, O, { repeats: 'signs' });
  const m = A.mergeTracks([{ bars: res.tracks[0].bars, role: 'lh', offset: 0 }], o);
  eq(hand(m.bars[0].hands.lh), '0:E2/0.333 0.333:H2/0.333 0.667:E3/0.333 1:G3/1 2:H3/2');
  const xml = A.buildMusicXML({ bars: m.bars, fifths: 0, o }, 'Triolen');
  eq((xml.match(/<time-modification>/g) || []).length, 3, 'drei Triolennoten');
  eq([(xml.match(/<tuplet type="start"\/>/g) || []).length, (xml.match(/<tuplet type="stop"\/>/g) || []).length], [1, 1], 'eine Triolenklammer');
  require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'tabklavier-triolen.musicxml'), xml);
});

if (AT) test('Guitar Pro: gerade Achtel bleiben gerade', () => {
  const res = A.readGp(gpFromTex('.\n\\track "Gitarre"\n\\staff {tabs}\n:8 0.6 2.5 2.4 0.3 0.2 0.3 2.4 2.5'), AT);
  eq(res.tracks[0].bars[0].events.map(e => num(e.on)), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
});

/* ---------- Bendings ---------- */
test('Bending 7b9 klingt als Zielton', () => {
  const { r } = bars(`G|-------------|
D|-------------|
A|-------------|
E|-0---7b9-----|`);
  eq(r.bars[0].events.map(e => A.noteName(e.midi[0])), ['E1', 'C#2'], 'Bund 9 statt 7, kein zusätzlicher Ton');
  const { r: r2 } = bars(`G|-------------|
D|-------------|
A|-------------|
E|-0---7b(9)r7-|`);
  eq(r2.bars[0].events.map(e => A.noteName(e.midi[0])), ['E1', 'C#2', 'H1'], 'Bend, dann Zurückziehen auf Bund 7');
});

/* ---------- Akkord-Sheets ---------- */
test('Akkordsymbole werden zu Tönen', () => {
  const c = t => { const x = A.chordTones(t); return x && [x.root, x.bass, x.third, x.fifth, x.ext]; };
  eq(c('Am'), [9, 9, 3, 7, []]);
  eq(c('Cmaj7'), [0, 0, 4, 7, [11]]);
  eq(c('CM7'), [0, 0, 4, 7, [11]], 'großes M = Dur-Septime');
  eq(c('G7'), [7, 7, 4, 7, [10]]);
  eq(c('Dsus4'), [2, 2, 5, 7, []]);
  eq(c('Bm7b5'), [11, 11, 3, 6, [10]]);
  eq(c('C/E'), [0, 4, 4, 7, []], 'Slash-Akkord: Bass E');
  eq(c('Cadd9'), [0, 0, 4, 7, [14]]);
  eq(c('Cdim7'), [0, 0, 3, 6, [9]]);
  eq(c('C6/9'), [0, 0, 4, 7, [9, 14]], '6/9 ist kein Slash-Akkord');
  eq(c('E5'), [4, 4, null, 7, []], 'Powerchord');
  eq(c('Hm'), [11, 11, 3, 7, []], 'deutsches H');
  eq(c('Xyz'), null);
});

test('Griffe rechts mit kurzen Wegen', () => {
  let prev = null;
  const v = ['Am', 'F', 'C', 'G'].map(ch => { prev = A.voiceChord(A.chordTones(ch), prev, 4); return prev.map(A.noteName).join(' '); });
  eq(v, ['C4 E4 A4', 'C4 F4 A4', 'C4 E4 G4', 'H3 D4 G4']);
});

const G = { len: 1, pattern: 'beats', shift: 0, octave: 0, role: 'auto', maxN: 4 };
const sheetBars = (txt, g = {}, o = O) => A.chordBars(A.parseChordSheet(txt), o, Object.assign({}, G, g));
const byHand = (b, h) => b.events.filter(e => e.hand === h).map(ev).join(' ');

test('Ultimate-Guitar-Sheet: Abschnitte, Akkorde über dem Text, (x2)', () => {
  const r = sheetBars(`[Intro]
Am  F  C  G  (x2)

[Verse 1]
Am                F
I walked along the river
C                    G
nothing left to say`);
  eq(r.bars.length, 8);
  eq(r.bars.map(b => b.chords.map(c => c.text).join()), ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G']);
  eq([r.bars[0].label, r.bars[4].label], ['Intro', 'Verse 1']);
  eq([r.bars[0].repStart, r.bars[3].repEnd, r.bars[3].times], [true, true, 2]);
  eq(byHand(r.bars[0], 'rh'), '0:C4+E4+A4/1 1:C4+E4+A4/1 2:C4+E4+A4/1 3:C4+E4+A4/1', 'Viertel-Griffe');
  eq(byHand(r.bars[0], 'lh'), '0:A2/2 2:E3/2', 'Bass auf 1, Quinte auf 3');
});

test('Taktschreibweise mit % und zwei Akkorden im Takt', () => {
  const r = sheetBars('| Am . . . | F . . . | C . G . | % |', { pattern: 'hold' });
  eq(r.bars.map(b => b.chords.map(c => c.on + c.text).join()), ['0Am', '0F', '0C,2G', '0C,2G']);
  eq(byHand(r.bars[0], 'lh'), '0:A2+A3/4', 'liegender Bass mit Oktave');
});

test('Schlag-Striche und „Intro:“ vor den Akkorden', () => {
  const r = sheetBars('Intro: Am / / / F / / / C / G /', { pattern: 'eighths' });
  eq(r.bars.length, 3);
  eq(r.bars[0].label, 'Intro');
  eq(r.bars[2].chords.map(c => c.on + c.text), ['0C', '2G']);
  eq(r.bars[0].events.filter(e => e.hand === 'rh').length, 8, 'Achtel rechts');
});

test('Capo verschiebt Klang und Akkordnamen', () => {
  const r = sheetBars('Am   C   G/B', { shift: 2, pattern: 'arp' });
  eq(r.bars.map(b => b.chords[0].text), ['Bm', 'D', 'A/C#']);
  eq(byHand(r.bars[0], 'lh').split(' ').slice(0, 4).join(' '), '0:H2/0.5 0.5:F#3/0.5 1:H3/0.5 1.5:F#3/0.5', 'gebrochener Bass');
});

test('Walzer im 3/4', () => {
  const o3 = Object.assign({}, O, { ts: { num: 3, den: 4 }, B: 3 });
  const r = sheetBars('C  G7  C', {}, o3);
  eq(byHand(r.bars[0], 'lh'), '0:C3/1');
  eq(byHand(r.bars[0], 'rh'), '1:C4+E4+G4/1 2:C4+E4+G4/1');
});

test('Akkord-Spur im Klaviersatz: Bass links, Griffe rechts, auch unter der Teilung', () => {
  const r = sheetBars('Am  F', { pattern: 'hold' });
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], Object.assign({}, O, { split: 72 }));
  eq(hand(m.bars[0].hands.rh), '0:C4+E4+A4/4');
  eq(hand(m.bars[0].hands.lh), '0:A2+A3/4');
});

test('Liedtext wird nicht als Akkord gelesen', () => {
  const sh = A.parseChordSheet(`Capo 3
[Chorus]
C           Am
Be a hero, I said
G
And so it goes`);
  eq(sh.count, 3);
});

/* ---------- MIDI-Export ---------- */
// Kleiner Leser für Standard-MIDI-Dateien, unabhängig von der Seite
function readMidi(bytes) {
  const d = Buffer.from(bytes); let p = 0;
  const str = n => { const s = d.toString('latin1', p, p + n); p += n; return s; };
  const u32 = () => { const v = d.readUInt32BE(p); p += 4; return v; };
  const u16 = () => { const v = d.readUInt16BE(p); p += 2; return v; };
  const vlq = () => { let v = 0, b; do { b = d[p++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
  if (str(4) !== 'MThd') throw new Error('Kopf beginnt nicht mit MThd');
  const head = { len: u32(), format: u16(), ntrks: u16(), ppq: u16() };
  const tracks = [];
  for (let i = 0; i < head.ntrks; i++) {
    if (str(4) !== 'MTrk') throw new Error('Spur ' + i + ' beginnt nicht mit MTrk');
    const stop = u32() + p, evs = [], deltas = []; let t = 0, rs = 0;
    while (p < stop) {
      const dt = vlq(); deltas.push(dt); t += dt;
      let st = d[p]; if (st & 0x80) p++; else st = rs;
      if (st === 0xff) { const type = d[p++], n = vlq(); evs.push({ t, meta: type, data: [...d.subarray(p, p + n)] }); p += n; }
      else if (st === 0xf0 || st === 0xf7) p += vlq();
      else { rs = st; const n = (st & 0xe0) === 0xc0 ? 1 : 2; evs.push({ t, st: st & 0xf0, ch: st & 15, data: [...d.subarray(p, p + n)] }); p += n; }
    }
    if (p !== stop) throw new Error('Spurlänge von Spur ' + i + ' stimmt nicht');
    const last = evs[evs.length - 1];
    if (!last || last.meta !== 0x2f) throw new Error('Spur ' + i + ' endet nicht mit End-of-Track');
    tracks.push({ evs, deltas, end: last.t });
  }
  if (p !== d.length) throw new Error('Daten nach der letzten Spur');
  return Object.assign(head, { tracks });
}
const metaOf = (tr, type) => tr.evs.filter(e => e.meta === type);
const txt = e => String.fromCharCode(...e.data);
// Note-On/Off zu Noten paaren; wirft bei Off ohne On oder doppeltem On
function midiNotes(tr) {
  const open = {}, out = [];
  for (const e of tr.evs) {
    if (e.st === 0x90 && e.data[1] > 0) {
      const k = e.ch + ':' + e.data[0];
      if (open[k]) throw new Error(`Note ${k} bei Tick ${e.t} noch nicht beendet`);
      open[k] = e;
    } else if (e.st === 0x80 || (e.st === 0x90 && e.data[1] === 0)) {
      const k = e.ch + ':' + e.data[0], on = open[k];
      if (!on) throw new Error(`Note-Off ohne Note-On: ${k} bei Tick ${e.t}`);
      out.push({ ch: e.ch, m: e.data[0], st: on.t, en: e.t, vel: on.data[1] }); delete open[k];
    }
  }
  if (Object.keys(open).length) throw new Error('Nicht beendete Noten: ' + Object.keys(open).join(', '));
  return out.sort((a, b) => a.st - b.st || a.m - b.m);
}
function exampleScore(repeats) {
  const { r } = bars(A.EXAMPLE);
  const o = Object.assign({}, O, { repeats, chords: true, sections: true });
  let b = r.bars; if (repeats === 'expand') b = A.expandBars(b);
  return { bars: A.mergeTracks([{ bars: b, role: 'auto', offset: 0 }], o).bars, fifths: 1, o };
}
const ev4 = (on, dur, ...midi) => ({ on, dur, midi, tied: [] });

test('MIDI: Kopf MThd, Format 1, eine Spur je Hand, Tempo, Taktart, Tonart', () => {
  const f = readMidi(A.buildMidi(exampleScore('signs'), 'Über & Co', 120));
  eq([f.len, f.format, f.ntrks, f.ppq], [6, 1, 3, 960], 'Kopf');
  if (f.ntrks < 2) throw new Error('weniger als 2 Spuren');
  const [c, rh, lh] = f.tracks;
  eq(metaOf(c, 0x03).map(txt), ['Ueber & Co'], 'Titel ohne Umlaute');
  eq([metaOf(rh, 0x03).map(txt), metaOf(lh, 0x03).map(txt)], [['Rechte Hand'], ['Linke Hand']], 'Spurnamen');
  eq(metaOf(c, 0x51).map(e => e.t + ':' + ((e.data[0] << 16) | (e.data[1] << 8) | e.data[2])), ['0:500000'], 'Tempo 120 = 500000 µs je Viertel');
  eq(metaOf(c, 0x58).map(e => e.t + ':' + e.data.join(',')), ['0:4,2,24,8'], 'Taktart 4/4');
  eq(metaOf(c, 0x59).map(e => e.data.join(',')), ['1,0'], 'Tonart G-Dur');
  eq(metaOf(c, 0x06).map(e => e.t / 3840 + ':' + txt(e)), ['0:Intro', '4:Intro', '8:Strophe', '12:Strophe', '16:Schluss'], 'Abschnitte als Marker');
  eq([rh, lh].map(tr => tr.evs.filter(e => e.st === 0xc0).map(e => e.ch + ':' + e.data[0]).join()), ['0:0', '1:0'], 'Klavier, rechts Kanal 1, links Kanal 2');
  eq([...new Set(midiNotes(rh).map(n => n.ch))].concat([...new Set(midiNotes(lh).map(n => n.ch))]), [0, 1], 'Kanäle der Noten');
});

test('MIDI: Delta-Zeiten, Note-On/Off-Paare und Gesamtlänge mit ausgeschriebenen Wiederholungen', () => {
  const S = exampleScore('signs'), f = readMidi(A.buildMidi(S, 'Test', 96));
  const [, rh, lh] = f.tracks, BAR = 4 * 960;
  eq(A.playOrder(S.bars).length, 17, 'gespielte Takte');
  eq(f.tracks.map(tr => tr.end), [17 * BAR, 17 * BAR, 17 * BAR], 'alle Spuren enden nach 17 Takten');
  const L = midiNotes(lh), R = midiNotes(rh);
  eq(L.slice(0, 8).map(n => n.st + '-' + n.en + ':' + A.noteName(n.m)).join(' '),
    '0-480:E2 480-960:H2 960-1440:E3 1440-1920:G3 1920-2400:H3 2400-2880:G3 2880-3360:E3 3360-3840:H2', 'erster Takt links');
  eq(lh.deltas.slice(0, 6), [0, 0, 0, 480, 0, 480], 'Delta-Zeiten: Name, Klang, Note-On, Off+On …');
  eq(L.filter(n => n.st >= 4 * BAR && n.st < 5 * BAR).map(n => n.st - 4 * BAR + ':' + n.m), L.filter(n => n.st < BAR).map(n => n.st + ':' + n.m), 'Wiederholung: Takt 5 = Takt 1');
  const count = A.playOrder(S.bars).reduce((a, i) => a + S.bars[i].hands.rh.reduce((s, e) => s + e.midi.length, 0) + S.bars[i].hands.lh.reduce((s, e) => s + e.midi.length, 0), 0);
  eq(R.length + L.length, count, 'jede Note einmal, mit Note-Off');
  for (const tr of [rh, lh]) {
    const ons = tr.evs.filter(e => e.st === 0x90).length, offs = tr.evs.filter(e => e.st === 0x80).length;
    eq(ons, offs, 'gleich viele Note-On und Note-Off');
  }
  if ([...R, ...L].some(n => n.en <= n.st || n.vel < 1)) throw new Error('Note ohne Länge oder ohne Anschlag');
  eq(Buffer.from(A.buildMidi(exampleScore('expand'), 'Test', 96)).equals(Buffer.from(A.buildMidi(S, 'Test', 96))), true, 'ausgeschriebene Wiederholungen ergeben dieselbe Datei');
});

test('MIDI: Triolen genau, Haltebögen zusammengezogen, Taktwechsel', () => {
  const S = { fifths: -3, o: { sections: true }, bars: [
    { ts: { num: 4, den: 4 }, label: null, hands: { rh: [ev4(0, 1 / 3, 72), ev4(1 / 3, 1 / 3, 74), ev4(2 / 3, 1 / 3, 76), ev4(1, 1 / 6, 77), ev4(7 / 6, 1 / 6, 79), ev4(8 / 6, 1 / 6, 81), ev4(1.5, 2.5, 84)], lh: [ev4(0, 4, 48, 55)] } },
    { ts: { num: 6, den: 8 }, label: 'Bridge', hands: { rh: [Object.assign(ev4(0, 1.5, 84), { tied: [84] }), ev4(1.5, 1.5, 83)], lh: [ev4(0, 3, 48)] } },
    { ts: { num: 3, den: 4 }, label: null, hands: { rh: [ev4(0, 3)], lh: [ev4(0, 1, 36)] } }
  ] };
  const f = readMidi(A.buildMidi(S, '', 60));
  const [c, rh, lh] = f.tracks;
  eq(midiNotes(rh).map(n => n.st + '-' + n.en).join(' '), '0-320 320-640 640-960 960-1120 1120-1280 1280-1440 1440-5280 5280-6720', 'Triolen in Ticks, c‴ über den Taktstrich gebunden');
  eq(midiNotes(lh).map(n => n.st + '-' + n.en + ':' + n.m).join(' '), '0-3840:48 0-3840:55 3840-6720:48 6720-7680:36', 'links: gleiche Taste neu angeschlagen, keine Bindung');
  eq(metaOf(c, 0x58).map(e => e.t + ':' + e.data.join(',')), ['0:4,2,24,8', '3840:6,3,36,8', '6720:3,2,24,8'], 'Taktwechsel 4/4, 6/8, 3/4');
  eq(metaOf(c, 0x59).map(e => e.data.join(',')), ['253,0'], 'Es-Dur: drei b');
  eq(metaOf(c, 0x51).map(e => (e.data[0] << 16) | (e.data[1] << 8) | e.data[2]), [1000000], 'Tempo 60');
  eq(metaOf(c, 0x03).map(txt), ['Klaviernoten'], 'Ersatztitel');
  eq(f.tracks.map(tr => tr.end), [9600, 9600, 9600], 'Gesamtlänge 4/4 + 6/8 + 3/4 = 3840 + 2880 + 2880, auch mit Pause am Ende');
  eq(metaOf(readMidi(A.buildMidi(Object.assign({}, S, { o: { sections: false } }), '', 60)).tracks[0], 0x06).length, 0, 'Abschnitte ausgeblendet: keine Marker');
});

if (AT) test('MIDI mit alphaTab gegengelesen: dieselben Töne zur selben Zeit wie aus dem MusicXML', () => {
  const S = exampleScore('signs');
  const s = new AT.Settings();
  const score = AT.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(A.buildMusicXML(S, 'Gegenprobe')), s);
  const mf = new AT.midi.MidiFile();
  new AT.midi.MidiFileGenerator(score, s, new AT.midi.AlphaSynthMidiFileHandler(mf)).generate();
  eq(mf.division, 960, 'alphaTab rechnet auch mit 960 Ticks');
  const theirs = mf.events.filter(e => e.type === AT.midi.MidiEventType.NoteOn).map(e => e.tick + ':' + e.noteKey).sort();
  const f = readMidi(A.buildMidi(S, 'Gegenprobe', 120));
  const ours = [...midiNotes(f.tracks[1]), ...midiNotes(f.tracks[2])].map(n => n.st + ':' + n.m).sort();
  eq(ours.length, theirs.length, 'Anzahl Töne');
  eq(ours, theirs, 'Töne und Zeitpunkte');
});

if (AT) test('MIDI: Guitar-Pro-Triolen und -Tempo, mit alphaTab gegengelesen', () => {
  const res = A.readGp(gpFromTex('\\tempo 140\n.\n\\track "Gitarre"\n\\staff {tabs}\n:8 0.6{tu 3} 2.5{tu 3} 2.4{tu 3} :4 0.3 :2 0.2 | :16 0.3{tu 3} 0.3{tu 3} 0.3{tu 3} 0.3{tu 3} 0.3{tu 3} 0.3{tu 3} :4 2.4 :2 0.2'), AT);
  eq(res.tempo, 140, 'Tempo aus der Datei');
  const o = Object.assign({}, O, { repeats: 'signs' });
  const S = { bars: A.mergeTracks([{ bars: res.tracks[0].bars, role: 'lh', offset: 0 }], o).bars, fifths: 0, o };
  const f = readMidi(A.buildMidi(S, res.title, res.tempo));
  eq(metaOf(f.tracks[0], 0x51).map(e => (e.data[0] << 16) | (e.data[1] << 8) | e.data[2]), [Math.round(60e6 / 140)], 'Tempo 140');
  eq(midiNotes(f.tracks[2]).slice(0, 3).map(n => n.st + '-' + n.en).join(' '), '0-320 320-640 640-960', 'Achteltriolen');
  eq(midiNotes(f.tracks[2]).slice(5, 11).map(n => n.st - 3840).join(' '), '0 160 320 480 640 800', 'Sechzehnteltriolen');
  const s = new AT.Settings();
  const score = AT.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(A.buildMusicXML(S, 'GP')), s);
  const mf = new AT.midi.MidiFile();
  new AT.midi.MidiFileGenerator(score, s, new AT.midi.AlphaSynthMidiFileHandler(mf)).generate();
  eq(midiNotes(f.tracks[2]).map(n => n.st + ':' + n.m), mf.events.filter(e => e.type === AT.midi.MidiEventType.NoteOn).map(e => e.tick + ':' + e.noteKey), 'gleiche Töne wie alphaTab');
  require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'tabklavier-triolen.mid'), A.buildMidi(S, 'Triolen', res.tempo));
});

/* ---------- Songliste ---------- */
const OLD = JSON.stringify({
  s: { title: 'Wonderwall', bpm: '87', time: '4/4', transpose: 2, split: '60' },
  t: [{ kind: 'text', name: 'Gitarre 2', text: 'e|--3--|', tuningSel: 'auto', capo: 2, capoAuto: false, octave: 0, offset: 0, role: 'auto', roleTouched: false, active: true, example: false, pattern: 'beats', chordLen: '1' },
    { kind: 'chords', name: 'Akkorde', text: 'Em G D A7sus4', active: false }]
});

test('Alter Einzelstand wird zum ersten Song', () => {
  const lib = A.migrateLegacy(OLD, 1700000000000, 'sA');
  eq(lib.cur, 'sA');
  eq(lib.songs.length, 1);
  eq(lib.songs[0].changed, 1700000000000);
  eq(A.songName(lib.songs[0].state), 'Wonderwall');
  eq(lib.songs[0].state.s.transpose, '2', 'Zahlen werden wie Formularwerte zu Text');
  eq(lib.songs[0].state.t.map(t => t.kind + ':' + t.name), ['text:Gitarre 2', 'chords:Akkorde']);
  eq(lib.songs[0].state.t[0].capo, 2);
  eq([A.migrateLegacy(null, 1, 'x'), A.migrateLegacy('kaputt{', 1, 'x'), A.migrateLegacy('{"t":[]}', 1, 'x')], [null, null, null], 'nichts Brauchbares');
});

test('Zustand prüfen: Laufzeitwerte und falsche Typen fliegen raus', () => {
  const st = A.normState({ s: { title: 'X', bpm: 90, bad: { a: 1 }, nan: NaN }, t: [
    { kind: 'text', text: 'e|-0-|', id: 7, parsedFor: 'e|-0-|', missing: 'x', capo: '3', active: true, extra: 'bleibt', obj: { x: 1 } },
    { kind: 'virus', text: 'nein' }, null, 'Text',
    { kind: 'gp', name: 'Lead', file: 'song.gp', fileId: 'f1-2', part: 1 }] });
  eq(st.s, { title: 'X', bpm: '90' });
  eq(st.t, [{ kind: 'text', text: 'e|-0-|', active: true, extra: 'bleibt' }, { kind: 'gp', name: 'Lead', file: 'song.gp', fileId: 'f1-2', part: 1 }]);
  eq(A.normState({ t: [] }), null);
  eq(A.songName({ s: { title: '   ' } }), 'Ohne Titel');
});

test('Songliste lesen: doppelte und kaputte Einträge, aktueller Song', () => {
  const st = { s: { title: 'A' }, t: [] };
  const lib = A.readLib(JSON.stringify({ v: 1, cur: 'weg', songs: [{ id: 's1', changed: 5, state: st }, { id: 's1', changed: 9, state: st },
    { id: 'bad id!', state: st }, { id: 's2', state: { t: [] } }, { id: 's3', changed: -4, state: st }] }));
  eq(lib.songs.map(x => x.id + ':' + x.changed), ['s1:5', 's3:0']);
  eq(lib.cur, 's1', 'unbekannter aktueller Song → erster');
  eq(A.readLib('{"songs":"nein"}'), null);
  eq(A.readLib(''), null);
});

test('Sicherungsdatei: hin und zurück, fremde Dateien abgelehnt', () => {
  const songs = A.migrateLegacy(OLD, 1700000000000, 'sA').songs;
  const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
  const id = A.fileId(bytes);
  const b = A.makeBackup(songs, { [id]: A.b64enc(bytes), 'x/../böse': 'AAAA' }, Date.UTC(2026, 11, 12));
  eq(b.app, 'tabs-zu-klaviernoten');
  eq(b.exported, '2026-12-12T00:00:00.000Z');
  eq(b.songs[0].name, 'Wonderwall');
  const back = A.readBackup(JSON.parse(JSON.stringify(b)));
  eq(back.songs, songs);
  eq(Object.keys(back.files), [id], 'nur gültige Datei-Kennungen');
  eq(Array.from(A.b64dec(back.files[id])), [0, 1, 2, 250, 255, 128]);
  const err = d => { try { A.readBackup(d); return ''; } catch (e) { return e.message; } };
  eq(err({ s: {}, t: [] }), 'Das ist keine Sicherung von „Tabs zu Klaviernoten“.');
  eq(/neueren Fassung/.test(err({ app: 'tabs-zu-klaviernoten', format: 2, songs: [] })), true);
});

test('Laden aus Datei: neue dazu, neuere Fassung gewinnt', () => {
  const st = t => ({ s: { title: t }, t: [] });
  const have = [{ id: 'a', changed: 10, state: st('A') }, { id: 'b', changed: 50, state: st('B jetzt') }];
  const m = A.mergeSongs(have, [{ id: 'a', changed: 20, state: st('A neu') }, { id: 'b', changed: 40, state: st('B alt') },
    { id: 'c', changed: 30, state: st('C') }, { id: 'a', changed: 25, state: st('A neu') }]);
  eq(m.songs.map(x => x.id + ':' + x.state.s.title), ['a:A neu', 'b:B jetzt', 'c:C']);
  eq([m.added, m.updated, m.kept], [1, 1, 2]);
  eq(have[0].state.s.title, 'A', 'Eingabe bleibt unverändert');
});

test('Ordner: aufräumen, Baum, Weg, Kreise und verwaiste Songs', () => {
  const st = t => ({ s: { title: t }, t: [] });
  const lib = A.readLib(JSON.stringify({ v: 1, dir: 'dRock', sort: 'recent', songs: [
    { id: 's1', changed: 1, folder: 'dRock', state: st('Wonderwall') }, { id: 's2', changed: 2, folder: 'dWeg', state: st('Zombie') },
    { id: 's3', changed: 3, folder: 'kaputt!', state: st('Creep') }], folders: [
    { id: 'dRock', name: '  Rock   Klassiker ', parent: '' }, { id: 'dSommer', name: 'Setlist Sommer', parent: 'dRock', changed: 5 },
    { id: 'dA', name: 'A', parent: 'dB' }, { id: 'dB', name: 'B', parent: 'dA' }, { id: 'dX', name: '', parent: 'dNix' },
    { id: 'dRock', name: 'doppelt' }, { id: 'falsch', name: 'F' }, null] }));
  eq(lib.folders.map(f => `${f.id}<${f.parent}:${f.name}`), ['dRock<:Rock Klassiker', 'dSommer<dRock:Setlist Sommer', 'dA<:A', 'dB<dA:B', 'dX<:Ordner'],
    'Leerzeichen, Kreis aufgelöst, unbekannter Elternordner → oben');
  eq(lib.songs.map(x => x.id + ':' + (x.folder || '-')), ['s1:dRock', 's2:-', 's3:-'], 'unbekannter Ordner → oben');
  eq([lib.dir, lib.sort], ['dRock', 'recent']);
  eq([A.readLib('{"songs":[],"dir":"dNix"}').dir, A.readLib('{"songs":[]}').sort], ['', 'name']);
  eq(A.folderTree(lib.folders).map(x => '  '.repeat(x.depth) + x.f.name), ['A', '  B', 'Ordner', 'Rock Klassiker', '  Setlist Sommer'], 'nach Namen, Unterordner eingerückt');
  eq(A.folderPath(lib.folders, 'dSommer').map(f => f.name), ['Rock Klassiker', 'Setlist Sommer']);
  eq([...A.folderAndBelow(lib.folders, 'dA')], ['dA', 'dB']);
  eq(['Song 10', 'song 2', 'Äpfel', 'Zebra'].sort(A.byName), ['Äpfel', 'song 2', 'Song 10', 'Zebra'], 'Zahlen der Größe nach');
});

test('Ordner löschen: Inhalt rutscht nach oben; Sicherung mit Ordnern; Suche', () => {
  const st = t => ({ s: { title: t }, t: [] });
  const folders = [{ id: 'dRock', name: 'Rock', parent: '', changed: 1 }, { id: 'dSommer', name: 'Sommer', parent: 'dRock', changed: 1 }, { id: 'dAlt', name: 'Alt', parent: 'dSommer', changed: 1 }];
  const songs = [{ id: 's1', changed: 1, folder: 'dSommer', state: st('Wonderwall') }, { id: 's2', changed: 1, folder: 'dRock', state: st('Zombie') }];
  const r = A.removeFolder(folders, songs, 'dSommer', 99);
  eq(r.folders.map(f => `${f.id}<${f.parent}@${f.changed}/${f.moved || 0}`), ['dRock<@1/0', 'dAlt<dRock@1/99'], 'verschoben, nicht geändert');
  eq(r.songs.map(x => `${x.id}:${x.folder}@${x.changed}/${x.moved || 0}`), ['s1:dRock@1/99', 's2:dRock@1/0']);
  const top = A.removeFolder(folders, songs, 'dRock', 5).songs.find(x => x.id === 's2');
  eq('folder' in top, false, 'ganz oben: kein Ordner-Feld');
  const b = JSON.parse(JSON.stringify(A.makeBackup(songs, {}, 0, folders)));
  eq(b.songs[0].folder, 'dSommer');
  const back = A.readBackup(b);
  eq([back.folders, back.songs], [folders, songs], 'hin und zurück');
  eq(A.readBackup({ app: 'tabs-zu-klaviernoten', songs: [{ id: 's9', folder: 'dRock', state: st('X') }] }).songs[0].folder, undefined, 'alte Datei ohne Ordner');
  const bm = A.readBackup(JSON.parse(JSON.stringify(A.makeBackup([{ id: 's1', changed: 1, moved: 5, folder: 'dRock', state: st('X') }], {}, 0, [{ id: 'dRock', name: 'Rock', parent: '', changed: 1, moved: 7 }]))));
  eq([bm.songs[0].moved, bm.folders[0].moved], [5, 7], 'Zeit des Verschiebens bleibt in der Sicherung');
  const m = A.mergeFolders(folders, [{ id: 'dRock', name: 'Rock neu', parent: '', changed: 2 }, { id: 'dSommer', name: 'alt', parent: '', changed: 0 }, { id: 'dNeu', name: 'Neu', parent: 'dRock', changed: 3 }]);
  eq(m.map(f => f.name), ['Rock neu', 'Sommer', 'Alt', 'Neu'], 'neuere Fassung gewinnt, neue dazu');
  const mv = A.mergeSongs(songs, [Object.assign(A.withFolder(songs[1], 'dSommer'), { changed: 5 })]);
  eq([mv.updated, mv.songs[1].folder], [1, 'dSommer'], 'verschobener Song gilt als neuere Fassung (ältere Datei ohne moved)');
  // Neuere Fassung: verschoben wird mit moved, geändert mit changed; beides kommt getrennt an, wie beim gemeinsamen Speicher
  const mv2 = A.mergeSongs(songs, [Object.assign(A.withFolder(songs[1], 'dSommer'), { moved: 5 })]);
  eq([mv2.updated, mv2.songs[1].folder, mv2.songs[1].moved, mv2.songs[1].changed], [1, 'dSommer', 5, 1], 'nur verschoben kommt auch an');
  const both = A.mergeSongs([{ id: 's1', changed: 1, moved: 9, folder: 'dRock', state: st('hier verschoben') }], [{ id: 's1', changed: 5, folder: 'dSommer', state: st('dort geändert') }]);
  eq([both.updated, both.songs[0].state.s.title, both.songs[0].folder, both.songs[0].moved, both.songs[0].changed], [1, 'dort geändert', 'dRock', 9, 5], 'Inhalt aus der Datei, eigenes Verschieben bleibt');
  const same = A.mergeSongs(songs, [Object.assign({}, songs[0], { changed: 7 })]);
  eq([same.updated, same.kept, same.songs[0].changed], [0, 1, 1], 'gleicher Inhalt am gleichen Ort: schon vorhanden');
  // Ordner: Sommer in der Datei nach oben verschoben (moved), Rock dort umbenannt; Rock wurde hier selbst zuletzt verschoben
  const here = folders.map(f => f.id === 'dRock' ? Object.assign({}, f, { moved: 4 }) : f);
  const fm = A.mergeFolders(here, [Object.assign({}, folders.find(f => f.id === 'dSommer'), { parent: '', moved: 5 }), { id: 'dRock', name: 'Rock 2', parent: 'dSommer', changed: 3 }]);
  eq(fm.map(f => `${f.name}<${f.parent}@${f.changed}/${f.moved || 0}`), ['Rock 2<@3/4', 'Sommer<@1/5', 'Alt<dSommer@1/0'], 'Ordner: Name aus changed, Ort aus moved');
  eq(A.findSongs([...songs, { id: 's3', state: st('Café del Mar') }], 'cafe MAR').map(x => x.id), ['s3'], 'ohne Akzente, alle Wörter');
  eq(A.findSongs(songs, '  ').length, 0);
});

test('Datei-Kennung, Base64 und Verweise', () => {
  const big = new Uint8Array(70000).map((_, i) => (i * 7) & 255);
  eq(Array.from(A.b64dec(A.b64enc(big))).every((v, i) => v === big[i]), true, 'große Datei in Stücken');
  eq(A.fileId(big) === A.fileId(big.slice()), true);
  eq(A.fileId(big) === A.fileId(big.subarray(1)), false);
  eq(/^f[a-z0-9]+-[a-z0-9]+$/.test(A.fileId(big)), true);
  const songs = [{ state: { t: [{ kind: 'gp', fileId: 'f1' }, { kind: 'gp', fileId: 'f1' }, { kind: 'text' }] } }, { state: { t: [{ kind: 'pdf', fileId: 'f2' }] } }];
  eq([...A.fileRefs(songs)], ['f1', 'f2']);
});

test('Rhythmus-Wahl je Takt bleibt im gespeicherten Song, Fremdes fliegt raus', () => {
  const st = A.normState({ s: { title: 'R' }, t: [{ kind: 'text', text: 'e|-0-|', rhythms: [
    { i: 3, sig: 'abc12', r: '3' }, { i: 1, r: '16' }, { i: -1, r: '8' }, { i: 2, r: 'jazz' }, { i: 4, sig: '<img>', r: 'even' }, 'x', null] }] });
  eq(st.t[0].rhythms, [{ i: 3, sig: 'abc12', r: '3' }, { i: 1, sig: '', r: '16' }, { i: 4, sig: '', r: 'even' }]);
  eq('rhythms' in A.normState({ s: {}, t: [{ kind: 'text', rhythms: 'nein' }] }).t[0], false);
});

test('Änderungszeit lesbar', () => {
  const now = new Date(2026, 11, 12, 18, 0).getTime();
  eq(A.whenText(new Date(2026, 11, 12, 14, 32).getTime(), now), 'heute, 14:32');
  eq(A.whenText(new Date(2026, 11, 11, 9, 5).getTime(), now), 'gestern, 9:05');
  eq(A.whenText(new Date(2026, 10, 3, 9, 5).getTime(), now), '03.11.2026');
  eq(A.whenText(0, now), '');
});

/* ---------- Teilen per Link ---------- */
const zlib = require('zlib');
const bytes = s => new TextEncoder().encode(s);
const STATE = {
  s: { title: 'Überleitung – Gitarre 2 für Michael ♪', bpm: '112', time: '6/8', rhythm: 'auto', key: 'auto', transpose: '-2', split: '60', perLine: 'auto',
    maxNotes: '4', maxSpan: '12', repeats: 'signs', chords: '1', sections: '1', cpb: '0' },
  t: [
    { kind: 'text', pattern: 'beats', chordLen: '1', name: 'Gitarre 2 (ÄÖÜ äöü ß)', text: A.EXAMPLE, tuningSel: 'auto', custom: 'E2 A2 D3 G3 B3 E4',
      capo: 2, capoAuto: false, octave: 12, offset: -1, role: 'rh', roleTouched: true, active: true, example: false },
    { kind: 'chords', pattern: 'arp', chordLen: '0.5', name: 'Akkorde', text: '[Strophe]\nAm          F\nÜber den Wolken 🎹\nC   G/H', tuningSel: 'D#2 G#2 C#3 F#3 A#3 D#4',
      custom: '', capo: 0, capoAuto: true, octave: 0, offset: 0, role: 'auto', roleTouched: false, active: false, example: false }
  ]
};

test('Base64url: alle Bytewerte und Längen hin und zurück', () => {
  const all = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let n = 0; n <= 7; n++) eq([...A.b64uDecode(A.b64uEncode(all.subarray(0, n)))], [...all.subarray(0, n)], 'Länge ' + n);
  eq(A.b64uEncode(all), Buffer.from(all).toString('base64url'));
  eq([...A.b64uDecode(A.b64uEncode(all))], [...all]);
  eq(A.b64uEncode(Uint8Array.of(0xfb, 0xff)), '-_8', 'URL-sichere Zeichen, ohne =');
  eq([...A.b64uDecode('+/8=')], [0xfb, 0xff], 'normales Base64 geht auch');
});

test('Entpacken wie zlib: gespeicherte Blöcke, feste und dynamische Huffman-Codes', () => {
  let x = 1;
  const rnd = Uint8Array.from({ length: 70000 }, () => (x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 24);
  const inputs = [bytes(''), bytes('a'), bytes(A.EXAMPLE), bytes(JSON.stringify(STATE)), bytes('ab'.repeat(40000) + 'Ende'), rnd, bytes(A.EXAMPLE.repeat(30))];
  const C = zlib.constants;
  const variants = [{ level: 0 }, { level: 1 }, { level: 6 }, { level: 9 }, { strategy: C.Z_FIXED }, { strategy: C.Z_HUFFMAN_ONLY }, { strategy: C.Z_RLE }];
  for (const inp of inputs) for (const v of variants) {
    const out = A.inflateRaw(zlib.deflateRawSync(inp, v));
    if (Buffer.compare(Buffer.from(out), Buffer.from(inp))) throw new Error(`falsch entpackt: ${inp.length} Bytes, ${JSON.stringify(v)}`);
  }
});

test('Teilen: hin und zurück derselbe Zustand, auch mit Umlauten', () => {
  const raw = A.shareBytes(STATE);
  const link = A.packShare(raw, zlib.deflateRawSync(raw));
  eq(link.slice(0, 6), 'song=z', 'komprimiert');
  eq(A.decodeShare('#' + link), STATE);
  const plain = A.packShare(raw, null);
  eq(plain.slice(0, 6), 'song=j', 'ohne CompressionStream');
  eq(A.decodeShare(plain), STATE);
  eq(A.packShare(raw, zlib.deflateRawSync(raw, { level: 0 })).slice(0, 6), 'song=j', 'Packen lohnt nicht: roh');
});

test('Teilen: Tab-Links bleiben kurz', () => {
  const raw = A.shareBytes({ s: { title: 'Beispiel' }, t: [{ kind: 'text', name: 'Gitarre', text: A.EXAMPLE }] });
  const link = A.packShare(raw, zlib.deflateRawSync(raw));
  if (link.length > raw.length * 0.6) throw new Error(`zu lang: ${link.length} Zeichen bei ${raw.length} Bytes`);
});

test('Teilen: abgeschnittene, kaputte und fremde Links', () => {
  eq(A.decodeShare(''), null);
  eq(A.decodeShare('#abschnitt'), null, 'normaler Anker');
  const raw = A.shareBytes(STATE), link = A.packShare(raw, zlib.deflateRawSync(raw));
  const throws = (h, what) => {
    let msg = '';
    try { A.decodeShare(h); } catch (e) { msg = e.message; }
    if (!/Link/.test(msg)) throw new Error(`kein verständlicher Fehler bei: ${what} (${msg})`);
  };
  throws(link.slice(0, Math.floor(link.length / 2)), 'abgeschnitten');
  throws(link.slice(0, -3), 'Ende fehlt');
  throws('song=zä', 'ungültige Zeichen');
  throws('song=x123', 'unbekanntes Format');
  throws('song=j' + A.b64uEncode(bytes('{"v":1}')), 'ohne Spuren');
  throws('song=j' + A.b64uEncode(bytes('{"v":2,"s":{},"t":[]}')), 'neuere Version');
});

test('Fremde Daten werden aufgeräumt', () => {
  const t = A.cleanTrack({ kind: 'gp', name: 'X', text: 5, offset: '"><img src=x onerror=alert(1)>', capo: 99, octave: '12', role: 'beide',
    gp: { bars: [] }, parsedFor: 'x', id: 7, extra: { a: 1 }, neu: 'bleibt' });
  eq(t, { kind: 'text', name: 'X', text: '5', offset: 0, capo: 12, octave: 12, role: 'auto', neu: 'bleibt' });
  const st = A.cleanState({ s: { title: 'T', bpm: 120, evil: { x: 1 }, 'bad key': 'x' }, t: [null, 'x', { text: 'e|--|' }] });
  eq(st, { s: { title: 'T', bpm: 120 }, t: [{ text: 'e|--|', kind: 'text' }] });
  eq(A.cleanState(null), { s: {}, t: [] });
});

test('Teilen-Link nimmt die Rhythmus-Wahl je Takt mit', () => {
  const st = { s: { title: 'R' }, t: [{ kind: 'text', text: 'e|-0-|', rhythms: [{ i: 2, sig: 'k3', r: '3' }, { i: 1, r: 'quatsch' }] }] };
  eq(A.cleanState(st).t[0].rhythms, [{ i: 2, sig: 'k3', r: '3' }]);
});

/* ---------- Klavier-Modus ---------- */
const PM = { pedal: 'chord', lh: 'root', block: false };
function piano(txt, pm = {}, oo = {}) {
  const o = Object.assign({}, O, oo);
  const { r } = bars(txt, {}, o);
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], o);
  return { m, o, before: m.bars.map(b => ({ rh: hand(b.hands.rh), lh: hand(b.hands.lh) })), segs: m.bars.map(A.harmonySegs),
    out: A.pianoMode(m.bars, o, Object.assign({}, PM, pm)) };
}
const segText = s => s.map(g => `${num(g.on)}-${num(g.end)}`).join(' ');
const TRAVIS = `e|-----------------|-----------------|
B|---1-------1-----|---0-------0-----|
G|-------0-------0-|-------0-------0-|
D|-----2-------2---|-----0-------0---|
A|-3---------------|---------2-------|
E|---------3-------|-3---------------|`;
const RIFF = `e|-----------------|
B|-----------------|
G|-----------------|
D|-2-2-2-2-5-5-7-7-|
A|-2-2-2-2-5-5-7-7-|
E|-0-0-0-0-3-3-5-5-|`;

test('Klavier-Modus: Arpeggio mit liegendem Grundton, übrige Töne rechts, Pedal je Takt', () => {
  const { out } = piano(A.EXAMPLE);
  eq(hand(out[0].hands.lh), '0:E2/4', 'liegender Grundton');
  eq(hand(out[0].hands.rh), '0:r/0.5 0.5:H3/0.5 1:E3/0.5 1.5:G3/0.5 2:H3/0.5 2.5:G3/0.5 3:E3/0.5 3.5:H3/0.5', 'H2 eine Oktave höher, E2-Wiederholung entfällt');
  eq(hand(out[1].hands.lh), '0:C3/4');
  eq(out[0].pedal, [{ on: 0, off: 4 }]);
  const pm = A.pedalMarks(out);
  eq([pm[0], pm[1], pm[8]], [[{ t: 0, type: 'start' }], [{ t: 0, type: 'change' }], [{ t: 0, type: 'change' }, { t: 4, type: 'stop' }]]);
});

test('Klavier-Modus: Oktave links, gebrochene Akkorde als Griff, Melodie bleibt', () => {
  const { out, before } = piano(A.EXAMPLE, { lh: 'octave', block: true });
  eq(hand(out[0].hands.lh), '0:E2+E3/4');
  eq(hand(out[0].hands.rh), '0:G3+H3/4', 'E3 liegt schon links');
  eq(hand(out[1].hands.rh), '0:E3+G3+H3+E4/4', 'Cmaj7 als Griff');
  eq(hand(out[3].hands.rh), hand(piano(A.EXAMPLE, { lh: 'octave' }).out[3].hands.rh), 'Arpeggio mit Durchgangston G bleibt gebrochen');
  eq(hand(out[7].hands.rh), before[7].rh, 'Melodie mit Tonschritt bleibt');
});

test('Klavier-Modus: Wechselbass bleibt ein Akkord, Powerchord-Riff wechselt', () => {
  const t = piano(TRAVIS);
  eq(t.segs.map(segText), ['0-4', '0-4'], 'Travis-Picking: ein Abschnitt je Takt');
  eq(t.out.map(b => hand(b.hands.lh)), ['0:C3/4', '0:G2/4'], 'Grundton, nicht die tiefere Quinte');
  const r = piano(RIFF, { block: true });
  eq(segText(r.segs[0]), '0-2 2-3 3-4');
  eq(hand(r.out[0].hands.lh), '0:E2/2 2:G2/1 3:A2/1');
  eq(hand(r.out[0].hands.rh), '0:E3+H3/0.5 0.5:E3+H3/0.5 1:E3+H3/0.5 1.5:E3+H3/0.5 2:G3+D4/0.5 2.5:G3+D4/0.5 3:E3+A3/0.5 3.5:E3+A3/0.5', 'wiederholte Griffe bleiben im Rhythmus');
  eq(A.pedalMarks(r.out)[0].map(p => p.t + p.type), ['0start', '2change', '3change', '4stop']);
});

test('Klavier-Modus: Akkordnamen trennen Abschnitte, Pedal je Takt nur am Taktanfang', () => {
  const tab = `   Am      F
e|-----------------|
B|-----------------|
G|-----2-------2---|
D|---2-------3-----|
A|-0---------------|
E|---------1-------|`;
  const c = piano(tab);
  eq(segText(c.segs[0]), '0-2 2-4');
  eq(hand(c.out[0].hands.lh), '0:A2/2 2:F2/2');
  eq(c.out[0].pedal, [{ on: 0, off: 2 }, { on: 2, off: 4 }]);
  eq(piano(tab, { pedal: 'bar' }).out[0].pedal, [{ on: 0, off: 4 }]);
  eq(piano(tab, { pedal: 'off', lh: 'off' }).out[0].pedal, []);
});

test('Klavier-Modus: Akkord-Spur behält ihr Begleitmuster und bekommt Pedal', () => {
  const r = sheetBars('Am  F', { pattern: 'arp' });
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], O);
  const before = JSON.stringify(m.bars.map(b => b.hands));
  A.pianoMode(m.bars, O, { pedal: 'chord', lh: 'octave', block: true });
  eq(JSON.stringify(m.bars.map(b => b.hands)), before);
  eq(m.bars.map(b => b.pedal), [[{ on: 0, off: 4 }], [{ on: 0, off: 4 }]]);
});

test('Pedal: Wechsel, Heben vor der Pause, Anhören hält den Ton', () => {
  const ts = { num: 4, den: 4 };
  const bs = [{ ts, pedal: [{ on: 0, off: 2 }, { on: 2, off: 3 }] }, { ts, pedal: [] }, { ts, pedal: [{ on: 1, off: 4 }] }, { ts, pedal: [{ on: 0, off: 4 }] }];
  eq(A.pedalMarks(bs).map(l => l.map(p => p.t + p.type).join(' ')), ['0start 2change 3stop', '', '1start', '0change 4stop']);
  eq([A.pedalHold(bs[0], 0.5, 1), A.pedalHold(bs[0], 2.5, 2.75), A.pedalHold(bs[0], 3, 3.5), A.pedalHold({ ts }, 0, 1)], [2, 3, 3.5, 1]);
});

test('MusicXML mit Pedal ist wohlgeformt, ohne Klavier-Modus unverändert', () => {
  const o = Object.assign({}, O, { repeats: 'signs', chords: true, sections: true });
  const plain = piano(A.EXAMPLE, {}, o).m;
  const { r } = bars(A.EXAMPLE);
  const m0 = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], o);
  if (m0.bars.some(b => b.pedal || b.acc)) throw new Error('ohne Klavier-Modus keine Pedal-Daten');
  if (A.buildMusicXML({ bars: m0.bars, fifths: 1, o }, 'T').includes('<pedal')) throw new Error('Pedal ohne Klavier-Modus');
  const xml = A.buildMusicXML({ bars: plain.bars, fifths: 1, o }, 'T');
  for (const s of ['<pedal type="start" line="yes" sign="yes"/>', '<pedal type="change" line="yes"/>', '<pedal type="stop" line="yes"/>'])
    if (!xml.includes(s)) throw new Error('fehlt: ' + s);
  if (!/<backup>[^]*?<direction placement="below"><direction-type><pedal type="start"[^]*?<staff>2<\/staff><\/direction>\n<note>/.test(xml)) throw new Error('Pedal steht nicht vor der ersten Note der linken Hand');
  if (!/<pedal type="stop" line="yes"\/><\/direction-type><staff>2<\/staff><\/direction>\n<barline location="right">/.test(xml)) throw new Error('Heben am Taktende fehlt');
  const lint = require('child_process').spawnSync('xmllint', ['--noout', '-'], { input: xml });
  if (!lint.error && lint.status !== 0) throw new Error('xmllint: ' + lint.stderr);
});

/* ---------- Anhören und Üben ---------- */
const evs = list => list.map(([on, dur, midi, tied]) => ({ on, dur, midi, tied: tied || [] }));
const pb = (rh, lh = [], x = {}) => Object.assign({ ts: { num: 4, den: 4 }, label: null, repStart: false, repEnd: false, times: 0, alt: 0,
  hands: { rh: evs(rh), lh: evs(lh) } }, x);
const nt = n => `${n.h}${A.noteName(n.m)}@${num(n.st)}-${num(n.en)}`;
const clk = p => p.clicks.map(c => num(c.t) + (c.down ? '!' : ''));

test('Zeitplan: Tempo in Prozent, beide Hände', () => {
  const B = [pb([[0, 1, [72]], [1, 1, [74]]], [[0, 2, [48]]]), pb([[0, 4, [76]]])];
  const p = A.playPlan(B, { bpm: 120, speed: 1 });
  eq(p.notes.map(nt), ['lhC3@0-1', 'rhC5@0-0.5', 'rhD5@0.5-1', 'rhE5@2-4']);
  eq([p.pre, p.len, p.from, p.to], [0, 4, 1, 2]);
  eq(p.marks, [{ t: 0, bi: 0 }, { t: 2, bi: 1 }]);
  const s = A.playPlan(B, { bpm: 120, speed: 0.5 });
  eq(num(s.len), 8, 'halbes Tempo, doppelte Länge');
  eq(nt(s.notes[3]), 'rhE5@4-8');
  eq(num(A.playPlan(B, { bpm: 120, speed: 2 }).len), 2, 'doppeltes Tempo');
});

test('Zeitplan: Takte von–bis mit Wiederholung und Bindebogen', () => {
  const B = [pb([[0, 4, [60]]]), pb([[0, 4, [62]]], [], { repStart: true }), pb([[0, 4, [62], [62]]]),
    pb([[0, 4, [64]]], [], { repEnd: true, times: 2 }), pb([[0, 4, [65]]])];
  const p = A.playPlan(B, { bpm: 60, from: 2, to: 4 });
  eq(p.marks.map(m => m.bi), [1, 2, 3, 1, 2, 3], 'beide Durchgänge der Wiederholung');
  eq(p.notes.map(nt), ['rhD4@0-8', 'rhE4@8-12', 'rhD4@12-20', 'rhE4@20-24'], 'gebundene Töne zusammengefasst');
  eq(p.len, 24);
  eq(A.playPlan(B, { bpm: 60, from: 4, to: 2 }).marks.map(m => m.bi), [1, 2, 3, 1, 2, 3], 'vertauschte Grenzen');
  eq(A.playPlan(B, { bpm: 60, from: 9, to: 0 }).marks.map(m => m.bi), [4], 'Grenzen auf das Stück begrenzt');
  eq(A.playPlan(B, { bpm: 60 }).marks.length, 8, 'ganzes Stück');
});

test('Einzähler: 4/4, 3/4 und 6/8 in punktierten Vierteln', () => {
  const p = A.playPlan([pb([[0, 4, [60]]])], { bpm: 120, countIn: 1 });
  eq(clk(p), ['0!', '0.5', '1', '1.5']);
  eq([p.pre, p.notes[0].st], [2, 0], 'Töne zählen ab dem Ende des Einzählers');
  eq(clk(A.playPlan([pb([[0, 3, [60]]], [], { ts: { num: 3, den: 4 } })], { bpm: 120, countIn: 1 })), ['0!', '0.5', '1']);
  const p68 = A.playPlan([pb([[0, 3, [60]]], [], { ts: { num: 6, den: 8 } })], { bpm: 120, countIn: 2 });
  eq(clk(p68), ['0!', '0.75', '1.5!', '2.25']);
  eq(p68.pre, 3);
  eq(A.playPlan([pb([[0, 4, [60]]])], { bpm: 120 }).clicks, [], 'ohne Einzähler');
});

test('Mitlaufender Takt mit Einzähler und Schleife', () => {
  const B = [pb([[0, 4, [60]]]), pb([[0, 4, [62]]]), pb([[0, 4, [64]]])];
  const p = A.playPlan(B, { bpm: 60, from: 2, to: 3, countIn: 1 });
  eq([p.from, p.to, p.pre, p.len], [2, 3, 4, 8]);
  eq([0, 3.9, 4, 7.9, 8, 11.9].map(t => A.planBar(p, t, false)), [-1, -1, 1, 1, 2, 2]);
  eq([12, 16.5].map(t => A.planBar(p, t, false)), [-1, -1], 'ohne Schleife zu Ende');
  eq([12, 16.5, 20.1].map(t => A.planBar(p, t, true)), [1, 2, 1], 'in der Schleife');
});

test('Beispiel-Tab: Abschnitte und Zeitplan mit Wiederholungen', () => {
  const { r } = bars(A.EXAMPLE);
  eq(A.sectionRanges(r.bars), [{ label: 'Intro', from: 1, to: 4 }, { label: 'Strophe', from: 5, to: 8 }, { label: 'Schluss', from: 9, to: 9 }]);
  const m = A.mergeTracks([{ bars: r.bars, role: 'auto', offset: 0 }], O);
  eq(A.playPlan(m.bars, { bpm: 60 }).len, 17 * 4, '2×4 + 2×4 + 1 Takte');
  const s = A.playPlan(m.bars, { bpm: 60, from: 5, to: 8 });
  eq([s.marks.length, s.len], [8, 32], 'Strophe mit Wiederholung');
  eq(s.notes.every(n => n.h === 'rh' || n.h === 'lh'), true, 'Hand an jedem Ton');
});

test('Klavierklang: nächste Stützstelle und Verstimmung', () => {
  const s = m => { const x = A.sampleFor(m); return x.name + ' ' + num(x.rate); };
  eq([60, 61, 62, 63, 69, 21, 20, 108, 110].map(s), ['C4 1', 'C4 1.059', 'Ds4 0.944', 'Ds4 1', 'A4 1', 'A0 1', 'A0 0.944', 'C8 1', 'C8 1.122']);
  const names = [...new Set(Array.from({ length: 128 }, (_, m) => A.sampleFor(m).name))];
  eq(names.length, 30, '30 Stützstellen von A0 bis C8');
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'klang', 'salamander');
  if (fs.existsSync(dir)) eq(names.filter(n => !fs.existsSync(path.join(dir, n + '.mp3'))), [], 'fehlende Dateien in klang/salamander');
});

test('Üben mit Klavier-Modus: Pedal hält den Ton auch im Übe-Plan', () => {
  const bar = { ts: { num: 4, den: 4 }, pedal: [{ on: 0, off: 4 }], hands: { rh: [{ on: 0, dur: 0.5, midi: [64], tied: [] }], lh: [{ on: 2, dur: 0.5, midi: [40], tied: [] }] } };
  const p = A.playPlan([bar], { bpm: 60, speed: 1 });
  eq(p.notes.map(n => n.m + ':' + n.st + '-' + n.en), ['64:0-4', '40:2-4']);
  const p2 = A.playPlan([Object.assign({}, bar, { pedal: [] })], { bpm: 120, speed: 0.5 });
  eq(p2.notes.map(n => n.m + ':' + n.st + '-' + n.en), ['64:0-0.5', '40:2-2.5'], 'ohne Pedal wie notiert, halbes Tempo');
});

/* ---------- Probenmodus ---------- */
test('Probenmodus: Seiten aus ganzen Notenzeilen', () => {
  // Titel, Untertitel, fünf Notenzeilen à 200 px, Seitenhöhe 500 px
  const blocks = [{ top: 4, height: 32 }, { top: 38, height: 20 }, ...[0, 1, 2, 3, 4].map(k => ({ top: 58 + 200 * k, height: 200 }))];
  const pages = A.pageBreaks(blocks, 500);
  eq(pages, [{ y: 0, first: 0 }, { y: 458, first: 4 }, { y: 858, first: 6 }]);
  eq(blocks.every(b => b.top + b.height <= pages[A.pageAt(pages, b.top)].y + 500), true, 'keine Zeile wird zerschnitten');
  eq(A.pageAt(pages, blocks[5].top), 1, 'Zeile 4 steht auf Seite 2');
  eq(A.pageAt(pages, blocks[6].top), 2);
  eq(A.pageAt(pages, 0), 0);
  eq(A.pageBreaks([{ top: 0, height: 250 }, { top: 250, height: 250 }], 500), [{ y: 0, first: 0 }], 'genau eine Seite voll');
  eq(A.pageBreaks([], 500), [{ y: 0, first: 0 }], 'leer');
  eq(A.pageBreaks(blocks, 0), [{ y: 0, first: 0 }], 'ohne Höhe');
});

test('Probenmodus: zu hohe Zeile wird geteilt, danach geht es normal weiter', () => {
  const blocks = [{ top: 0, height: 100 }, { top: 100, height: 1100 }, { top: 1200, height: 100 }];
  const pages = A.pageBreaks(blocks, 500);
  eq(pages, [{ y: 0, first: 0 }, { y: 100, first: 1 }, { y: 600, first: 1 }, { y: 1100, first: 1 }]);
  eq(A.pageAt(pages, blocks[2].top), 3, 'kleine Zeile passt unter den Rest');
  eq(A.pageAt(pages, blocks[1].top), 1);
  eq(A.pageBreaks([{ top: 4, height: 1200 }], 500).map(p => p.y), [0, 500, 1000], 'erste Seite bleibt nicht leer');
});

test('Probenmodus: Stufen der Notengröße', () => {
  eq(A.zoomStep(1, 1), 1.15);
  eq(A.zoomStep(1, -1), 0.9);
  eq(A.zoomStep(1.2, 1), 1.3, 'erst runden, dann weiter');
  eq(A.zoomStep(1.08, 0), 1.15);
  eq(A.zoomStep(2.3, 1), 2.3, 'oben begrenzt');
  eq(A.zoomStep(0.5, -1), 0.8, 'unten begrenzt');
});

/* ---------- Gemeinsamer Speicher (GitHub) ---------- */
async function atest(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').join('\n     ')); }
}
// Nachgebaute GitHub-API: Contents (lesen, schreiben mit sha, Ordner auflisten, roh), Blobs, Repo-Info
function fakeGitHub(opt = {}) {
  const files = new Map(); let n = 0;
  const gh = { files, puts: 0, beforePut: null, bigLimit: opt.bigLimit || Infinity };
  const resp = (status, body, raw) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null },
    json: async () => body, arrayBuffer: async () => raw });
  gh.fetch = async (url, o) => {
    const m = /^https:\/\/api\.github\.com\/repos\/band\/daten(.*)$/.exec(url);
    if (!m) return resp(404, {});
    if (o.headers.Authorization !== 'Bearer ' + 'x'.repeat(30)) return resp(401, {});
    const path = m[1].split('/').map(decodeURIComponent).join('/');
    if (path === '') return resp(200, { private: true, full_name: 'band/daten', default_branch: 'main' });
    if (path === '/contents/' && o.method === 'GET') {
      const top = new Map();
      for (const k of files.keys()) { const [h, ...rest] = k.split('/'); top.set(h, rest.length ? 'dir' : 'file'); }
      return top.size ? resp(200, [...top].map(([name, type]) => ({ name, type, sha: type === 'dir' ? 'tree-' + name : files.get(name).sha }))) : resp(404, {});
    }
    const tr = /^\/git\/trees\/tree-(.+)$/.exec(path);
    if (tr) return resp(200, { truncated: false, tree: [...files.keys()].filter(k => k.startsWith(tr[1] + '/')).map(k => ({ path: k.slice(tr[1].length + 1), type: 'blob' })) });
    const bl = /^\/git\/blobs\/(.+)$/.exec(path);
    if (bl) { const f = [...files.values()].find(x => x.sha === bl[1]); return f ? resp(200, { content: f.b64, encoding: 'base64' }) : resp(404, {}); }
    const p = (/^\/contents\/(.+)$/.exec(path) || [])[1];
    if (!p) return resp(404, {});
    if (o.method === 'GET') {
      const f = files.get(p);
      if (f) {
        if (o.headers.Accept.includes('raw')) { const b = A.b64dec(f.b64); return resp(200, null, b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
        const big = f.b64.length > gh.bigLimit;
        return resp(200, { type: 'file', sha: f.sha, encoding: big ? 'none' : 'base64', content: big ? '' : f.b64.replace(/(.{60})/g, '$1\n') });
      }
      const kids = [...files.keys()].filter(k => k.startsWith(p + '/')).map(k => ({ type: 'file', name: k.slice(p.length + 1) }));
      return kids.length ? resp(200, kids) : resp(404, {});
    }
    if (o.method === 'PUT') {
      if (gh.beforePut) { const h = gh.beforePut; gh.beforePut = null; await h(p); }
      const b = JSON.parse(o.body), f = files.get(p);
      if (f && b.sha !== f.sha) return resp(b.sha ? 409 : 422, {});
      if (!f && b.sha) return resp(409, {});
      const sha = 'sha' + (++n); files.set(p, { b64: b.content, sha }); gh.puts++;
      return resp(f ? 200 : 201, { content: { sha } });
    }
    return resp(405, {});
  };
  gh.client = (token = 'x'.repeat(30)) => A.ghClient(gh.fetch, 'band/daten', token);
  gh.text = p => new TextDecoder().decode(A.b64dec(files.get(p).b64));
  return gh;
}
// Ein Gerät mit eigener Songliste und eigenen Dateien
function device() {
  const d = { lib: { songs: [], folders: [], gone: { s: {}, f: {} } }, files: {}, clock: 1000 };
  d.io = { local: () => JSON.parse(JSON.stringify(d.lib)), save: m => { d.lib = { songs: m.songs, folders: m.folders, gone: m.gone }; },
    fileB64: async id => d.files[id] || null, now: () => d.clock };
  d.song = (id, title, changed, extra = {}) => { d.lib.songs = d.lib.songs.filter(x => x.id !== id).concat([Object.assign({ id, changed, state: { s: { title }, t: extra.t || [] } }, extra.folder ? { folder: extra.folder } : {})]); };
  d.titles = () => d.lib.songs.map(x => x.id + ':' + x.state.s.title + (x.folder ? '@' + x.folder : '')).sort();
  return d;
}

await atest('Gemeinsam: zwei Geräte, Dateien, Löschen, gleichzeitiges Schreiben', async () => {
  const gh = fakeGitHub(), a = device(), b = device();
  const pdf = new Uint8Array([37, 80, 68, 70, 1, 2, 3, 250]), fid = A.fileId(pdf);
  a.lib.folders = [{ id: 'dRock', name: 'Rock', parent: '', changed: 900 }];
  a.song('s1', 'Wonderwall', 1000, { folder: 'dRock', t: [{ kind: 'pdf', name: 'Gitarre 2', file: 'Gitarre 2.PDF', fileId: fid }] });
  a.song('s2', 'Zombie', 1000);
  a.files[fid] = A.b64enc(pdf);
  let r = await A.syncShared(gh.client(), a.io);
  eq([r.pushed, r.up, r.toLocal, [...gh.files.keys()].sort()], [true, 1, false, ['dateien/' + fid + '.pdf', 'songs.json']], 'A lädt hoch');
  eq(/"songs":\[\n\{"id":"s1"/.test(gh.text('songs.json')), true, 'ein Song je Zeile');
  r = await A.syncShared(gh.client(), b.io);
  eq([r.pushed, r.toLocal, r.stats, b.titles(), b.lib.folders.map(f => f.name)], [false, true, { neu: 2, geaendert: 0, weg: 0 }, ['s1:Wonderwall@dRock', 's2:Zombie'], ['Rock']], 'B holt alles');
  eq([...(await gh.client().getFile('dateien/' + r.remoteFiles.get(fid)))], [...pdf], 'Datei kommt unverändert an');

  // B löscht s2 und ändert s1, A hat s2 vorher noch geändert und legt s3 an
  a.song('s2', 'Zombie (live)', 1500); a.song('s3', 'Creep', 2100);
  b.lib.songs = b.lib.songs.filter(x => x.id !== 's2'); b.lib.gone.s.s2 = 2000; b.song('s1', 'Wonderwall (Capo 2)', 2000, { folder: 'dRock', t: b.lib.songs[0].state.t });
  await A.syncShared(gh.client(), b.io);
  r = await A.syncShared(gh.client(), a.io);
  eq([a.titles(), r.stats], [['s1:Wonderwall (Capo 2)@dRock', 's3:Creep'], { neu: 0, geaendert: 1, weg: 1 }], 'A: Löschung von B gilt, Änderung von B gilt, s3 bleibt');
  await A.syncShared(gh.client(), b.io);
  eq(b.titles(), a.titles(), 'beide gleich');

  // Wer nach dem Löschen noch ändert, holt den Song zurück
  a.clock = 3000; a.song('s2', 'Zombie (neu)', 3000);
  await A.syncShared(gh.client(), a.io); await A.syncShared(gh.client(), b.io);
  eq([b.titles().includes('s2:Zombie (neu)'), 's2' in b.lib.gone.s], [true, false], 'geändert nach dem Löschen: wieder da');

  // Ordner gelöscht auf B (Songs rutschen nach oben), auf A vorher umbenannt
  a.lib.folders[0] = Object.assign({}, a.lib.folders[0], { name: 'Rock alt', changed: 3500 });
  const rm = A.removeFolder(b.lib.folders, b.lib.songs, 'dRock', 3600); b.lib.folders = rm.folders; b.lib.songs = rm.songs; b.lib.gone.f.dRock = 3600;
  await A.syncShared(gh.client(), a.io); await A.syncShared(gh.client(), b.io); await A.syncShared(gh.client(), a.io);
  eq([a.lib.folders.length, a.titles()[0]], [0, 's1:Wonderwall (Capo 2)'], 'Ordner weg, Song oben');

  // Gleichzeitig: B schreibt songs.json, während A gerade schreiben will → A liest neu und führt zusammen
  a.clock = b.clock = 5000; a.song('s4', 'Song A', 5000); b.song('s5', 'Song B', 5000);
  gh.beforePut = async p => { if (p === 'songs.json') await A.syncShared(gh.client(), b.io); };
  r = await A.syncShared(gh.client(), a.io);
  eq(r.pushed, true);
  await A.syncShared(gh.client(), b.io);
  eq([a.titles().filter(t => /s[45]/.test(t)), b.titles()], [['s4:Song A', 's5:Song B'], a.titles()], 'beide neuen Songs überall');

  // Nichts geändert: kein Schreiben
  const puts = gh.puts; r = await A.syncShared(gh.client(), a.io);
  eq([r.pushed, r.toLocal, gh.puts], [false, false, puts], 'nichts zu tun');
});

await atest('Gemeinsam: große songs.json über Blobs, Fehler, fremde Dateien', async () => {
  const gh = fakeGitHub({ bigLimit: 50 }), a = device(), b = device();
  for (let i = 0; i < 5; i++) a.song('s' + i, 'Song ' + i + ' äöü ♯', 1000 + i);
  await A.syncShared(gh.client(), a.io); await A.syncShared(gh.client(), b.io);
  eq(b.titles(), a.titles(), 'über git/blobs gelesen, Umlaute heil');
  let err = null; try { await A.syncShared(gh.client('y'.repeat(30)), a.io); } catch (e) { err = e.code; }
  eq(err, 'auth');
  err = null; try { await A.ghClient(async () => { throw new TypeError('Failed to fetch'); }, 'band/daten', 'x'.repeat(30)).info(); } catch (e) { err = e.code; }
  eq(err, 'offline');
  gh.files.set('songs.json', { b64: A.b64enc(new TextEncoder().encode('{"app":"etwas anderes","songs":[]}')), sha: 'x1' });
  err = null; try { await A.syncShared(gh.client(), a.io); } catch (e) { err = e.code; }
  eq(err, 'format', 'fremde songs.json wird nicht überschrieben');
});

test('Gemeinsam: Zusammenführen, Löschmarken, Zugangs-Link', () => {
  const st = t => ({ s: { title: t }, t: [] });
  // A in B verschoben (hier), B in A verschoben (anderes Gerät): kein Kreis
  const m = A.mergeShared({ songs: [{ id: 's1', changed: 5, state: st('lokal') }], folders: [{ id: 'dA', name: 'A', parent: 'dB', changed: 6 }, { id: 'dB', name: 'B', parent: '', changed: 5 }], gone: { s: {}, f: {} } },
    { songs: [{ id: 's1', changed: 5, state: st('Repo') }], folders: [{ id: 'dA', name: 'A', parent: '', changed: 5 }, { id: 'dB', name: 'B', parent: 'dA', changed: 6 }], gone: { s: { s9: 1 }, f: {} } }, 10);
  eq([m.songs[0].state.s.title, m.folders.map(f => f.id + '<' + f.parent), m.toLocal, m.toRemote], ['Repo', ['dA<', 'dB<dA'], true, true], 'gleich alt: Repo gilt; Kreis aufgelöst');
  const old = A.mergeShared({ songs: [], folders: [], gone: { s: { s1: 1 }, f: {} } }, { songs: [], folders: [], gone: { s: {}, f: {} } }, 1 + A.GONE_KEEP);
  eq(old.gone.s, {}, 'alte Löschmarken fallen weg');
  eq(A.readLib(JSON.stringify({ songs: [], gone: { s: { s1: 5, 'bö se': 3, s2: 'x' }, f: { dA: 7 } } })).gone, { s: { s1: 5 }, f: { dA: 7 } });
  const back = A.readShared(A.encodeShared({ songs: [{ id: 's1', changed: 5, folder: 'dA', state: st('X') }], folders: [{ id: 'dA', name: 'A', parent: '', changed: 1 }], gone: { s: { s2: 3 }, f: {} } }, 0));
  eq([back.songs[0].folder, back.gone.s.s2], ['dA', 3]);
  eq(A.unpackAccess(A.packAccess('lukas/tabs-daten', 'github_pat_' + 'A1'.repeat(20))), { repo: 'lukas/tabs-daten', token: 'github_pat_' + 'A1'.repeat(20) });
  eq([A.unpackAccess('kaputt'), A.unpackAccess(A.packAccess('böse repo', 'x'.repeat(30)))], [null, null]);
  // Eingefügter Zugangs-Link (App auf dem Home-Bildschirm): ganze Adresse, mit Text drumherum, nur ab #verbinden=
  const zug = A.packAccess('lukas/tabs-daten', 'github_pat_' + 'B2'.repeat(20)), soll = { repo: 'lukas/tabs-daten', token: 'github_pat_' + 'B2'.repeat(20) };
  eq([A.accessFromText('https://lukasschlotz.github.io/tabs-zu-klaviernoten/#verbinden=' + zug), A.accessFromText('  Hier: https://x.test/#verbinden=' + zug + ' \n'), A.accessFromText('#verbinden=' + zug)], [soll, soll, soll], 'Zugangs-Link eingefügt');
  eq([A.accessFromText('github_pat_' + 'B2'.repeat(20)), A.accessFromText(zug), A.accessFromText('https://x.test/#verbinden=' + zug.slice(0, 12)), A.accessFromText(''), A.accessFromText(null)], [null, null, null, null, null], 'Schlüssel allein oder kaputter Link: kein Link');
  eq([...A.sharedFileNames([{ state: { t: [{ fileId: 'f1', file: 'Riff.gp5', kind: 'gp' }, { fileId: 'f2', file: 'ohne Endung', kind: 'pdf' }] } }]).values()], ['f1.gp5', 'f2.pdf']);
});

await atest('Gemeinsam: Verschieben und Ändern getrennt, Kreis, Zählen, Hochladen mit Wiederholung, viele Dateien, Bremse', async () => {
  const st = t => ({ s: { title: t }, t: [] });
  // B ändert offline zwei Songs; A verschiebt den einen und löscht den Ordner des anderen: Inhalt von B, Platz von A
  const gh = fakeGitHub(), a = device(), b = device();
  a.lib.folders = [{ id: 'dAlt', name: 'Alt', parent: '', changed: 900 }, { id: 'dNeu', name: 'Neu', parent: '', changed: 900 }];
  a.song('s1', 'Wonderwall', 1000, { folder: 'dAlt' }); a.song('s2', 'Zombie', 1000, { folder: 'dAlt' });
  await A.syncShared(gh.client(), a.io); await A.syncShared(gh.client(), b.io);
  b.song('s1', 'Wonderwall (Capo 2)', 2000, { folder: 'dAlt' }); b.song('s2', 'Zombie (live)', 2000, { folder: 'dAlt' });
  a.lib.songs = a.lib.songs.map(x => x.id === 's1' ? Object.assign(A.withFolder(x, 'dNeu'), { moved: 2500 }) : x);
  const rm = A.removeFolder(a.lib.folders, a.lib.songs, 'dAlt', 2600); a.lib.folders = rm.folders; a.lib.songs = rm.songs; a.lib.gone.f.dAlt = 2600;
  await A.syncShared(gh.client(), a.io);
  let r = await A.syncShared(gh.client(), b.io);
  await A.syncShared(gh.client(), a.io);
  eq([b.titles(), a.titles(), b.lib.folders.map(f => f.id), r.stats], [['s1:Wonderwall (Capo 2)@dNeu', 's2:Zombie (live)'], b.titles(), ['dNeu'], { neu: 0, geaendert: 2, weg: 0 }],
    'Änderung von B bleibt, Platz von A gilt');
  const puts = gh.puts; await A.syncShared(gh.client(), a.io); await A.syncShared(gh.client(), b.io);
  eq(gh.puts, puts, 'danach kein Hin und Her');
  // Gelöscht, danach auf dem anderen Gerät nur verschoben: bleibt gelöscht
  const m2 = A.mergeShared({ songs: [{ id: 's1', changed: 5, moved: 50, folder: 'dA', state: st('X') }], folders: [{ id: 'dA', name: 'A', parent: '', changed: 1 }], gone: { s: {}, f: {} } },
    { songs: [], folders: [{ id: 'dA', name: 'A', parent: '', changed: 1 }], gone: { s: { s1: 10 }, f: {} } }, 60);
  eq([m2.songs.length, m2.gone.s.s1], [0, 10], 'Verschieben holt nichts zurück');

  // Kreis aus zwei Geräten: nur der Kreis wird aufgelöst, ein Unterordner darin bleibt, wo er ist
  const cyc = A.cleanFolders([{ id: 'dAlt', name: 'Alt', parent: 'dRock', changed: 1 }, { id: 'dPop', name: 'Pop', parent: 'dRock', changed: 1 }, { id: 'dRock', name: 'Rock', parent: 'dPop', changed: 1 }]);
  eq(cyc.map(f => f.id + '<' + f.parent), ['dAlt<dRock', 'dPop<', 'dRock<dPop'], 'Alt bleibt in Rock');

  // Ändert das andere Gerät denselben Song zwischen zwei Versuchen noch einmal, zählt er einmal
  const g2 = fakeGitHub(), x = device(), y = device();
  x.song('s1', 'Eins', 1000); await A.syncShared(g2.client(), x.io); await A.syncShared(g2.client(), y.io);
  x.song('s1', 'Eins (2)', 2000); await A.syncShared(g2.client(), x.io);
  y.song('s9', 'Neu auf Y', 2100);
  g2.beforePut = async p => { if (p === 'songs.json') { x.song('s1', 'Eins (3)', 2200); await A.syncShared(g2.client(), x.io); } };
  r = await A.syncShared(g2.client(), y.io);
  eq([r.stats, y.titles()], [{ neu: 0, geaendert: 1, weg: 0 }, ['s1:Eins (3)', 's9:Neu auf Y']], 'einmal gezählt');

  // Datei hochladen: 409 (gleichzeitig geschrieben) → noch einmal; 422 nur recht, wenn die Datei wirklich schon da ist
  const g3 = fakeGitHub(); let n409 = 0;
  const no = status => ({ ok: false, status, headers: { get: () => null }, json: async () => ({}) });
  const c3 = A.ghClient(async (u, o) => (o.method === 'PUT' && n409++ < 1) ? no(409) : g3.fetch(u, o), 'band/daten', 'x'.repeat(30));
  await c3.putFile('dateien/f1.pdf', A.b64enc(new Uint8Array([1, 2, 3])), 'Datei');
  eq([n409, g3.files.has('dateien/f1.pdf')], [2, true], 'nach 409 noch einmal');
  await c3.putFile('dateien/f1.pdf', A.b64enc(new Uint8Array([1, 2, 3])), 'Datei');
  let err = null; try { await A.ghClient(async (u, o) => o.method === 'PUT' ? no(422) : g3.fetch(u, o), 'band/daten', 'x'.repeat(30)).putFile('dateien/f2.pdf', 'AAAA', 'Datei'); } catch (e) { err = e.code; }
  eq(err, 'conflict', '422, aber die Datei ist nicht da: Fehler');
  // Nimmt GitHub eine Datei gar nicht an, geht der Abgleich ohne sie weiter; sie zählt nicht als hochgeladen
  const g5 = fakeGitHub(), z = device(), pdf2 = new Uint8Array([37, 80, 68, 70, 9, 9]), fid2 = A.fileId(pdf2);
  z.song('s1', 'Mit Datei', 1000, { t: [{ kind: 'pdf', name: 'Gitarre', file: 'Gitarre.pdf', fileId: fid2 }] }); z.files[fid2] = A.b64enc(pdf2);
  const c5 = A.ghClient(async (u, o) => o.method === 'PUT' && u.includes('/dateien/') ? no(422) : g5.fetch(u, o), 'band/daten', 'x'.repeat(30));
  r = await A.syncShared(c5, z.io);
  eq([r.up, r.notUp, r.pushed, r.remoteFiles.has(fid2), g5.files.has('songs.json')], [0, 1, true, false, true], 'Song geht trotzdem hoch');

  // Bremse bei vielen Dateien in kurzer Zeit (403 mit retry-after) ist kein Rechte-Problem
  const f403 = message => async () => ({ ok: false, status: 403, headers: { get: k => k === 'retry-after' && /rate/.test(message) ? '60' : null }, json: async () => ({ message }) });
  err = null; try { await A.ghClient(f403('You have exceeded a secondary rate limit.'), 'band/daten', 'x'.repeat(30)).putFile('dateien/f3.pdf', 'AAAA', 'Datei'); } catch (e) { err = e.code; }
  eq(err, 'rate', 'zweite Bremse');
  err = null; try { await A.ghClient(f403('Resource not accessible by personal access token'), 'band/daten', 'x'.repeat(30)).info(); } catch (e) { err = e.code; }
  eq(err, 'forbidden');
  // Verbindung bricht mitten in einer Datei ab: wie offline (später noch einmal), nicht „Datei kaputt“
  err = null; try { await A.ghClient(async () => ({ ok: true, status: 200, arrayBuffer: async () => { throw new TypeError('Load failed'); } }), 'band/daten', 'x'.repeat(30)).getFile('dateien/f1.pdf'); } catch (e) { err = e.code; }
  eq(err, 'offline', 'Abbruch in der Datei');

  // Mehr als 1000 Dateien: über den Git-Baum alle sichtbar
  const g4 = fakeGitHub();
  for (let i = 0; i < 1200; i++) g4.files.set(`dateien/f${i}.pdf`, { b64: 'AAAA', sha: 'x' + i });
  eq([(await g4.client().list('dateien')).length, await fakeGitHub().client().list('dateien')], [1200, []], 'alle Dateien; leeres Repo');
});

/* ---------- Tab-PDF nur als Bild ---------- */
// Eine Seite wie aus dem Browser-Druck (Höhe wie eine A4-Seite bei 1300 Punkten Breite): Notenlinien, Taktstriche, Bünde mit ausgesparter Linie, kleine Taktnummern darüber.
// Die Ziffern werden aus den mitgelieferten Formen gemalt (Feld für Feld), echte Schriften prüft das nicht.
function tabImage({ bars, frets, nums, big = null, tempo = null }) {
  const W = 1300, H = 1400, sp = 30, top = 600, data = new Uint8ClampedArray(W * H * 4).fill(255);
  const px = (x, y, v) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; };
  // Eine Zahl ab x (links), mittig auf der Höhe cy: erst die Linie aussparen, dann Ziffer für Ziffer malen
  const number = (val, set, x, cy, h) => {
    const gl = [...String(val)].map(ch => { const t = DIGITS[set].find(([k]) => k === ch)[1]; return { t, w: Math.round(t[0] * h) }; });
    const y0 = Math.round(cy - h / 2), x1 = x + gl.reduce((a, g) => a + g.w + Math.round(h * 0.12), 0);
    for (let y = y0 - 3; y < y0 + h + 3; y++) for (let xx = x - 3; xx < x1 + 3; xx++) px(xx, y, 255);
    for (const { t, w } of gl) {
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (t[1 + Math.floor(y / h * 10) * 7 + Math.floor(xx / w * 7)] > 0.5) px(x + xx, y0 + y, 0);
      x += w + Math.round(h * 0.12);
    }
  };
  for (let i = 0; i < 6; i++) for (let x = 50; x <= 1250; x++) px(x, top + i * sp, 0);
  for (const b of bars) for (let y = top; y <= top + 5 * sp; y++) { px(b, y, 0); px(b + 1, y, 0); }
  for (const [str, fret, x] of frets) number(fret, 'big', x - 13 * String(fret).length, top + str * sp, 26);
  nums.forEach((n, i) => { if (n !== null) number(n, 'small', bars[i] + 4, top - sp * 0.7, 17); });
  if (big) number(big[0], 'bold', big[1] - 15 * String(big[0]).length, top - sp * 1.5, 36);
  // Tempo: „=“ aus zwei Strichen vor der Zahl, auf Wunsch ein Punkt davor (punktierte Viertel); das Notenzeichen fehlt
  if (tempo) {
    const [val, x, dot] = tempo, cy = top - sp * 1.5;
    number(val, 'bold', x, cy, 30);
    for (const dy of [-6, 4]) for (let y = 0; y < 3; y++) for (let xx = x - 30; xx < x - 10; xx++) px(xx, cy + dy + y, 0);
    if (dot) for (let y = 0; y < 5; y++) for (let xx = x - 38; xx < x - 33; xx++) px(xx, cy + 8 + y, 0);
  }
  return { data, W, H };
}
test('Tab-PDF nur als Bild: Bünde, Saiten und Taktnummern aus den Bildpunkten', () => {
  const bars = [50, 350, 650, 950, 1250];
  const img = tabImage({ bars, frets: [[0, 3, 150], [2, 10, 250], [1, 5, 700], [5, 0, 1000]], nums: [1, 2, 6, 7] });
  const st = A.analysePage(img.data, img.W, img.H, []);
  eq(st.length, 1, 'eine Tab-Zeile');
  eq(st[0].image, true, 'aus dem Bild gelesen');
  eq(st[0].notes.map(n => `${n.str}:${n.fret}`), ['0:3', '1:5', '2:10', '5:0'], 'Saite und Bund');
  eq(st[0].barNums, [1, 2, 6, 7], 'Taktnummern');
  // Takt 6 folgt auf einen leeren Takt 2: dazwischen kommen die Takte 3 bis 5 (Mehrtaktpause)
  const b = A.pdfBars({ staves: st }, null, 0, 0, 4, 'auto');
  eq(b.length, 7, 'Takte samt Pause');
  eq(b[0].events.map(e => e.midi), [[67], [65]], 'Takt 1');
  eq(b[6].events.map(e => e.midi), [[40]], 'Takt 7');
});
test('Tab-PDF nur als Bild: falsch gelesene Taktnummer schiebt keine Takte ein, fehlende erste ist Takt 1', () => {
  const bars = [50, 350, 650, 950, 1250];
  // „9“ statt 2 (etwa ein Fleck) und die erste Nummer fehlt (am Rand abgeschnitten)
  const st = A.analysePage(...Object.values(tabImage({ bars, frets: [[0, 3, 150]], nums: [null, 9, 3, 4] })), []);
  eq(st[0].barNums, [null, 9, 3, 4], 'so gelesen');
  eq(A.pdfBars({ staves: st }, null, 0, 0, 4, 'auto').length, 4, 'keine eingeschobenen Takte');
  // Fehlt die erste Nummer und steht über dem leeren ersten Takt eine 16: Mehrtaktpause bis Takt 16
  const st2 = A.analysePage(...Object.values(tabImage({ bars, frets: [[0, 3, 450]], nums: [null, 17, 18, 19], big: [16, 200] })), []);
  eq(st2[0].multi[0], 16, 'Zahl der Mehrtaktpause');
  eq(A.pdfBars({ staves: st2 }, null, 0, 0, 4, 'auto').length, 19, 'Takte 1–16 und 17–19');
});

test('Tempo aus der Schrift: Notenzeichen, „=“ und Zahl', () => {
  const t = (str, x, w, fs = 36) => ({ str, x, yb: 489, fs, w });
  const bpm = texts => A.textTempos(texts).map(m => m.bpm);
  eq(bpm([t('\uECA5', 152, 15, 60), t('= 190', 177, 80)]), [190], 'Viertel wie bei Ultimate Guitar');
  eq(bpm([t('\uECA5', 152, 15, 60), t('\uECB7', 168, 6, 60), t('= 80', 177, 60)]), [120], 'punktierte Viertel');
  eq(bpm([t('♪ = 140', 150, 100)]), [70], 'Achtel');
  eq(bpm([t('\uECA5', 152, 15, 60), t('=', 177, 15), t('96', 200, 30)]), [96], '„=“ und Zahl getrennt');
  eq(bpm([t('= 120', 177, 80)]), [120], 'ohne Notenzeichen');
  eq(bpm([t('x=120', 177, 80), t('Capo = 2', 400, 120), t('= 12', 600, 50)]), [], 'keine Tempoangaben');
  // Auf einer Seite gehört es zur Tab-Zeile darunter; die Zahl über dem leeren Takt ist keine Mehrtaktpause
  const img = tabImage({ bars: [50, 350, 650, 950, 1250], frets: [[0, 3, 450]], nums: [1, 2, 3, 4] });
  const st = A.analysePage(img.data, img.W, img.H, [t('\uECA5', 150, 15, 60), t('= 83', 175, 60)].map(o => Object.assign(o, { yb: 560 }))
    .concat([{ str: '3', x: 445, yb: 607.2, fs: 20, w: 10 }]));   // der Bund als Schrift auf der obersten Saite
  eq([st[0].tempo, st[0].multi[0]], [83, 1], 'Tempo der Zeile, keine Pause');
});
test('Tempo aus dem Bild: „=“ vor einer Zahl über der ersten Zeile', () => {
  const bars = [50, 350, 650, 950, 1250];
  // Über dem leeren ersten Takt, mittig: früher als Mehrtaktpause gelesen
  let st = A.analysePage(...Object.values(tabImage({ bars, frets: [[0, 3, 450]], nums: [1, 2, 3, 4], tempo: [90, 185] })), []);
  eq([st[0].tempo, st[0].multi[0], st[0].barNums], [90, 1, [1, 2, 3, 4]], 'Tempo, keine Pause, Taktnummern');
  st = A.analysePage(...Object.values(tabImage({ bars, frets: [[0, 3, 450]], nums: [1, 2, 3, 4], tempo: [80, 120, true] })), []);
  eq(st[0].tempo, 120, 'punktierte Viertel');
  st = A.analysePage(...Object.values(tabImage({ bars, frets: [[0, 3, 450]], nums: [1, 2, 3, 4], big: [16, 200] })), []);
  eq([st[0].tempo, st[0].multi[0]], [undefined, 16], 'eine Pausenzahl ohne „=“ ist kein Tempo');
});

/* ---------- Offline-Speicher ---------- */
test('Offline: jede Datei in css/ und js/ steht in sw.js, jede Datei aus sw.js gibt es', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const list = JSON.parse(sw.slice(sw.indexOf('[', sw.indexOf('const FILES')), sw.indexOf('];', sw.indexOf('const FILES')) + 1).replace(/'/g, '"'));
  const walk = d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]) : [];
  const need = [...walk('css'), ...walk('js')].filter(f => !f.endsWith('.DS_Store'));
  eq(need.filter(f => !list.includes(f)), [], 'fehlen in sw.js');
  eq(list.filter(f => f !== './' && !fs.existsSync(path.join(root, f))), [], 'stehen in sw.js, gibt es aber nicht');
});

/* ---------- Liedtext (nur selbst ausgedachte Zeilen) ---------- */
test('Liedtext: Textzeile an den Akkordspalten teilen', () => {
  eq(A.splitLyric('Ein Testlied mit Text', [0, 12]), ['Ein Testlied', 'mit Text']);
  eq(A.splitLyric('Und wunderbar', [0, 8]), ['Und', 'wunderbar'], 'mitten im Wort: ganzes Wort zum Akkord');
  eq(A.splitLyric('wunderbar', [0, 3, 6]), ['wun-', 'der-', 'bar'], 'mehrere Akkorde über einem Wort: Trennstrich');
  eq(A.splitLyric('Oh ja das geht', [6]), ['Oh ja das geht'], 'Text vor dem ersten Akkord gehört dazu');
  eq(A.splitLyric('kurz', [0, 10]), ['kurz', ''], 'Akkord hinter dem Textende');
  eq(['Ein Testlied', 'e|---0---|', 'x2', '| Am | F |', '12 34'].map(A.lyricLike), [true, false, false, false, false]);
  eq(A.syllables([{ text: 'Ein' }, { text: 'Bei-' }, { text: 'spiel-' }, { text: 'text' }, { text: 'Zwei-', v: 1 }]).map(s => s.syl + ':' + s.text),
    ['single:Ein', 'begin:Bei', 'middle:spiel', 'end:text', 'begin:Zwei']);
});

test('Liedtext aus dem Akkord-Sheet landet im richtigen Takt', () => {
  const txt = ['[Strophe]', 'Am          F', 'Ein Testlied mit Text', 'C       G', 'Und wunderbar', '', '[Refrain]', '| Am | F |', '  Ein  Zwei',
    'C', 'Zeile eins', 'Zeile zwei', 'G', '', 'Allein nach Leerzeile', 'Am  F', 'e|---0---|'].join('\n');
  const sh = A.parseChordSheet(txt);
  eq([sh.count, sh.lyrics], [10, 5], 'Akkorde und Textzeilen');
  const r = sheetBars(txt);
  eq(r.bars.map(b => (b.lyrics || []).map(l => l.on + ':' + l.text).join(' | ')),
    ['0:Ein Testlied', '0:mit Text', '0:Und', '0:wunderbar', '0:Ein', '0:Zwei', '0:Zeile eins Zeile zwei', '', '', '']);
  eq(r.bars[4].label, 'Refrain', 'Abschnitt bleibt');
  const half = sheetBars('Am          F\nEin Testlied mit Text', { len: 0.5 });
  eq(half.bars[0].lyrics, [{ on: 0, text: 'Ein Testlied' }, { on: 2, text: 'mit Text' }], 'halber Takt je Akkord');
  const sl = sheetBars('Am / / / F / / /\nErst das und dann', {});
  eq(sl.bars.map(b => b.lyrics), [[{ on: 0, text: 'Erst das' }], [{ on: 0, text: 'und dann' }]], 'Schlag-Striche');
  eq(sheetBars('Am  F\nCapo: 2').bars.some(b => b.lyrics), false, 'Angaben wie „Capo: 2“ sind kein Text');
  eq(sheetBars('Am        F\nSie rief: komm her').bars.map(b => b.lyrics[0].text), ['Sie rief:', 'komm her'], 'Text mit Doppelpunkt schon');
});

test('„Nur Text“: Akkord-Spur liefert Liedtext und Akkordnamen, aber keine Töne', () => {
  const o = Object.assign({}, O, { repeats: 'signs', chords: true, sections: true, lyrics: true });
  const r = sheetBars('Am          F\nEin Testlied mit Text');
  const m = A.mergeTracks([{ bars: r.bars, role: 'none', offset: 0 }], o);
  eq(m.bars.map(b => [b.chords.map(c => c.text).join(), (b.lyrics || [])[0].text, b.hands.rh.every(e => !e.midi.length) && b.hands.lh.every(e => !e.midi.length)]),
    [['Am', 'Ein Testlied', true], ['F', 'mit Text', true]]);
  const both = A.mergeTracks([{ bars: [{ events: [{ on: 0, dur: 4, midi: [64], tied: [] }], ts: O.ts }], role: 'rh', offset: 0 }, { bars: r.bars, role: 'none', offset: 1 }], o);
  eq(both.bars.map(b => [hand(b.hands.rh), (b.lyrics || []).map(l => l.text).join()]), [['0:E4/4', ''], ['0:r/4', 'Ein Testlied'], ['0:r/4', 'mit Text']], 'mit Versatz');
  eq(A.cleanTrack({ kind: 'chords', text: '', role: 'none' }).role, 'none', 'bleibt beim Teilen erhalten');
});

test('Liedtext: Strophen beim Ausschreiben, MusicXML und MIDI', () => {
  const ts = O.ts, ev0 = [{ on: 0, dur: 2, midi: [48], tied: [] }, { on: 2, dur: 2, midi: [52], tied: [] }];
  const src = [{ events: ev0, ts, repStart: true, lyrics: [{ on: 0, text: 'Ers-' }, { on: 2, text: 'te' }, { on: 0, text: 'Zwei-', v: 1 }, { on: 2, text: 'te', v: 1 }] },
    { events: ev0, ts, repEnd: true, times: 2, lyrics: [{ on: 0, text: 'Stro-' }, { on: 2, text: 'phe' }] }];
  const ex = A.expandBars(src);
  eq(ex.map(b => b.lyrics.map(l => l.text).join(' ')), ['Ers- te', 'Stro- phe', 'Zwei- te', 'Stro- phe'], 'je Durchlauf die passende Strophe');
  const o = Object.assign({}, O, { repeats: 'signs', chords: true, sections: true, lyrics: true });
  const m = A.mergeTracks([{ bars: src, role: 'lh', offset: 0 }], o);
  const xml = A.buildMusicXML({ bars: m.bars, fifths: 0, o }, 'Liedtext');
  const lyr = [...xml.matchAll(/<lyric number="(\d)" placement="below"><syllabic>(\w+)<\/syllabic><text>([^<]*)<\/text><\/lyric>/g)].map(x => x.slice(1).join(':'));
  eq(lyr, ['1:begin:Ers', '2:begin:Zwei', '1:end:te', '2:end:te', '1:begin:Stro', '1:end:phe']);
  eq((xml.match(/<lyric /g) || []).length, 6, 'nur an der ersten Note eines Akkords');
  eq(A.buildMusicXML({ bars: m.bars, fifths: 0, o: Object.assign({}, o, { lyrics: false }) }, '').includes('<lyric'), false, 'ausgeblendet');
  const midi = readMidi(A.buildMidi({ bars: m.bars, fifths: 0, o }, '', 60));
  eq(metaOf(midi.tracks[0], 0x05).map(e => e.t / 960 + ':' + txt(e)), ['0:Ers', '2:te ', '4:Stro', '6:phe ', '8:Zwei', '10:te ', '12:Stro', '14:phe ']);
  eq(metaOf(readMidi(A.buildMidi({ bars: m.bars, fifths: 0, o: { lyrics: false } }, '', 60)).tracks[0], 0x05).length, 0, 'MIDI ohne Text');
});

if (AT) test('Guitar Pro: Liedtext Silbe für Silbe, auch zweite Strophe', () => {
  const res = A.readGp(gpFromTex('.\n\\track "Gesang"\n\\lyrics "Ein Bei-spiel-text hier"\n\\lyrics 0 "Noch ei-ne Stro-phe"\n\\staff {score}\nc4.4 d4.4 e4.4 f4.4 | g4.2 r.4 a4.4'), AT);
  const t = res.tracks[0];
  eq(t.lyrics, true);
  eq(t.bars[0].lyrics, [{ on: 0, text: 'Ein' }, { on: 0, text: 'Noch', v: 1 }, { on: 1, text: 'Bei-' }, { on: 1, text: 'ei-', v: 1 }, { on: 2, text: 'spiel-' }, { on: 2, text: 'ne', v: 1 },
    { on: 3, text: 'text' }, { on: 3, text: 'Stro-', v: 1 }]);
  eq(t.bars[1].lyrics, [{ on: 0, text: 'hier' }, { on: 0, text: 'phe', v: 1 }], 'Pause bekommt keinen Text');
  eq(t.bars[1].events.some(e => 'lyr' in e), false, 'Hilfsfeld wieder weg');
});

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
