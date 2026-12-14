// Aufruf: node tests/run.js   (ohne Abhängigkeiten; Guitar-Pro-Tests nutzen lib/alphaTab.min.js)
import * as A from './harness.js';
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

/* ---------- MP3 → Akkorde und Bass ---------- */
// Einsatzkurve wie aus echtem Klang: jeder Einsatz steigt kurz an und klingt über einige Frames ab
const FPS = 100;
function onsetCurve(dur, pulses) {
  const e = new Float32Array(Math.round(dur * FPS));
  for (const [t, v] of pulses) {
    const f = t * FPS;
    for (let k = Math.floor(f) - 2; k < f + 8; k++) { if (k < 0 || k >= e.length) continue; const d = k - f; e[k] += v * (d < 0 ? Math.max(0, 1 + d / 2) : Math.exp(-d / 2)); }
  }
  return A.normEnv(e, FPS);
}
// Künstlicher Song: Tonbild wie von Basic Pitch (Akkord um C4, Grundton um C2), Einsatzkurven, Basstöne auf jedem Schlag
const CH = { C: [0, 0], G: [7, 0], Am: [9, 1], F: [5, 0], Dm: [2, 1] };
function fakeSong(bpm, bpb, prog, o = {}) {
  const P = 60 / bpm, start = o.start || 0, nb = o.bars || 16, lead = o.lead || 0, dur = start + nb * bpb * P + 1;
  const frames = [];
  for (let f = 0, n = A.bpTimeFrame(dur); f < n; f++) {
    const t = A.bpFrameTime(f), row = new Float32Array(88).fill(0.1), bi = Math.floor((t - start) / P);
    if (t >= start && bi >= lead * bpb && bi < nb * bpb) {
      const [r, m] = CH[prog[Math.floor(bi / bpb) % prog.length]];
      for (const iv of [0, m ? 3 : 4, 7]) row[60 + (r + iv) % 12 - 21] = 0.8;
      row[36 + r - 21] = 0.9;
    }
    frames.push(row);
  }
  const all = [], low = [], notes = [];
  for (let i = lead * bpb; i < nb * bpb; i++) {
    const t = start + i * P;
    all.push([t, i % bpb ? 0.6 : 1], [t + P / 2, 0.3]); low.push([t, i % bpb ? 0.3 : 1]);
    notes.push({ t: t + 0.02, d: P * 0.9, m: 36 + CH[prog[Math.floor(i / bpb) % prog.length]][0], a: 0.6 });
  }
  return { d: { frames, env: [onsetCurve(dur, all), onsetCurve(dur, low)], fps: FPS, firstNote: A.firstNote(notes) }, notes };
}

test('MP3: Tempo aus der Einsatzkurve, auch bei 3-3-2-Rhythmus', () => {
  const pat = [1, 0.3, 0.8, 1, 0.3, 0.3, 1.6, 0.3];   // Bassdrum auf 1, 2+ und 4, Snare auf 2 und 4, Hi-Hat in Achteln
  const at = bpm => { const P = 60 / bpm, ps = []; for (let i = 0; i * P / 2 < 60; i++) ps.push([i * P / 2, pat[i % 8]]); return A.estimateTempo(onsetCurve(60, ps), FPS).bpm; };
  for (const bpm of [70, 80, 90, 100, 110, 120]) if (Math.abs(at(bpm) / bpm - 1) > 0.01) throw new Error(`${bpm} BPM erkannt als ${at(bpm).toFixed(1)}`);
  // Schnelle Stücke dürfen halb erkannt werden, aber nie im Dreier-Abstand: die Wahl trifft danach die Akkordlänge
  for (const bpm of [130, 140, 150]) { const r = at(bpm) / bpm; if (Math.abs(r - 1) > 0.01 && Math.abs(r - 0.5) > 0.01) throw new Error(`${bpm} BPM erkannt als ${at(bpm).toFixed(1)}`); }
});

test('MP3: Akkorde je Takt, halbes oder doppeltes Tempo nach der Akkordlänge, Taktanfang', () => {
  const run = (bpm, bpb, prog, o, ao) => A.analyseSong(fakeSong(bpm, bpb, prog, o).d, Object.assign({ bpb }, ao));
  let a = run(120, 4, ['C', 'G', 'Am', 'F']);
  eq([Math.round(a.bpm), a.phase, a.sheet.lead, a.sheet.bars.length], [120, 0, 0, 16]);
  eq(a.sheet.text.split('\n')[0], '| C | G | Am | F |');
  eq(a.key.name, 'C-Dur');
  a = run(190, 4, ['C', 'G', 'Am', 'F']);
  eq([Math.round(a.bpm), a.tempoAlt.map(Math.round)], [190, [95, 190]], 'erst halb geschätzt, die Akkordlänge wählt das Doppelte');
  const late = fakeSong(96, 4, ['Am', 'F', 'C', 'G'], { lead: 2, start: 0.7 });
  if (Math.abs(A.firstSound(late.d.frames) - (0.7 + 5)) > 0.03) throw new Error('erster Klang bei ' + A.firstSound(late.d.frames));
  eq(A.firstSound([new Float32Array(88), new Float32Array(88)]), 0, 'Stille');
  a = run(96, 4, ['Am', 'F', 'C', 'G'], { lead: 2, start: 0.7 });
  eq([Math.round(a.bpm), a.tempoAlt.map(Math.round)], [96, [96, 192]], 'nicht verdoppelt');
  eq([a.beats[a.phase] > 5.6 && a.beats[a.phase] < 5.8, a.sheet.text.split('\n')[0]], [true, '| C | G | Am | F |'], 'erster Takt beim ersten Ton');
  a = run(150, 3, ['C', 'F', 'G', 'C']);
  eq([Math.round(a.bpm), a.bpb, a.sheet.text.split('\n')[0]], [150, 3, '| C | F | G | C |'], 'Dreiertakt');
  a = run(120, 4, ['C', 'G', 'Am', 'F'], {}, { bpm: 60 });
  eq([a.bpm, a.sheet.bars.slice(0, -1).every(b => b.split(' ').length === 2)], [60, true], 'festes halbes Tempo: zwei Akkorde je Takt');
  a = run(120, 4, ['C', 'G', 'Am', 'F'], {}, { bpm: 120, phase: 2 });
  eq([a.phase0, a.sheet.text.split('\n')[0]], [2, '| C G | G Am | Am F | F C |'], 'Taktanfang von Hand verschoben');
});

test('MP3: Akkord-Sheet aus Akkorden je Schlag', () => {
  const s = A.chordSheet(['N.C.', 'N.C.', 'N.C.', 'N.C.', 'C', 'C', 'C', 'G', 'G', 'G', 'Am', 'Am', 'N.C.', 'N.C.', 'N.C.', 'N.C.', 'F', 'F', 'F', 'F', 'N.C.', 'N.C.', 'N.C.', 'N.C.'], 0, 4, 4);
  eq([s.lead, s.bars, s.text], [1, ['C', 'G Am', 'Am', 'F'], '| C | G Am | Am | F |'], 'Stille vorn als Versatz, mitten im Song klingt der Akkord weiter, hinten weg');
  eq(A.chordSheet(['C', 'C', 'F', 'G', 'G', 'G'], 0, 3).bars, ['C', 'G'], 'Dreiertakt: Mehrheit im Takt');
  eq(A.chordSheet(['C', 'G', 'G', 'G', 'D', 'D', 'D', 'D', 'Em', 'Em', 'Em', 'Em', 'C', 'C', 'C', 'C', 'D', 'D', 'D', 'D'], 0, 4, 2).text, '| C G | D |\n| Em | C |\n| D |', 'Zeilen');
  eq(A.chordSheet([], 0, 4), { text: '', bars: [], lead: 0 });
});

test('MP3: Töne aufs Raster, einstimmig, Oktavsprünge geglättet (für herausgelesene Töne)', () => {
  const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5];
  const raw = [
    { t: 0.52, d: 0.45, m: 40, a: 0.6 }, { t: 0.53, d: 0.4, m: 52, a: 0.5 },   // gleichzeitig: der tiefere, kräftigere bleibt
    { t: 1.03, d: 0.2, m: 40, a: 0.6 }, { t: 1.55, d: 0.4, m: 52, a: 0.7 },    // 52 springt eine Oktave weg und zurück
    { t: 2.02, d: 0.42, m: 43, a: 0.6 }, { t: 2.5, d: 0.04, m: 45, a: 0.9 },   // zu kurz
    { t: 3.0, d: 0.4, m: 80, a: 0.9 }, { t: 3.03, d: 0.9, m: 45, a: 0.1 }];    // zu hoch, zu leise
  const o = { lo: 28, hi: 52, mono: 'low', minDur: 0.08, minAmp: 0.25, legato: 0.5, beats, first: 1, grid: 4 };
  const clean = A.cleanNotes(raw, o);
  eq(clean.map(n => n.m), [40, 40, 52, 43]);
  const g = A.notesOnGrid(clean, o);
  eq(g.map(n => `${n.on}:${n.dur}:${n.midi}`), ['0:1:40', '1:1:40', '2:1:52', '3:0.75:43'], 'auf Schlag 2 beginnt Takt 1; kleine Lücken geschlossen');
  eq(A.smoothOctaves(g, 28, 60).map(n => n.midi), [40, 40, 40, 43], 'einzelner Oktavsprung zurück');
  eq(A.smoothOctaves([40, 52, 52, 52].map((m, i) => ({ on: i, dur: 1, midi: m })), 28, 60).map(n => n.midi), [40, 52, 52, 52], 'Lauf in neuer Lage bleibt');
  eq(A.smoothOctaves([30, 30, 42, 30].map((m, i) => ({ on: i, dur: 1, midi: m })), 31, 60).map(n => n.midi), [30, 30, 42, 30], 'nicht unter den Tonumfang');
  eq(A.cleanNotes([{ t: 1, d: 0.5, m: 43, a: 0.55 }, { t: 1.01, d: 0.5, m: 31, a: 0.5 }], o).map(n => n.m), [31], 'im Bass zählt der tiefere Ton mehr');
  eq(A.cleanNotes([{ t: 1, d: 0.45, m: 45, a: 0.6 }, { t: 1.15, d: 0.16, m: 29, a: 0.36 }], o).map(n => `${n.m}/${n.d}`), ['45/0.45'], 'schwacher Nachhall (Bassdrum) fällt weg');
  eq(A.cleanNotes([{ t: 1, d: 0.45, m: 45, a: 0.6 }, { t: 1.25, d: 0.4, m: 43, a: 0.6 }], o).map(n => `${n.m}/${num(n.d)}`), ['45/0.25', '43/0.4'], 'neuer Einsatz beendet den Ton davor');
});

test('MP3: Basslinie aus dem Tonbild, feste Lage, Einsätze', () => {
  const s = fakeSong(120, 4, ['C', 'G', 'Am', 'F']), a = A.analyseSong(s.d, { bpb: 4 }), b = A.bassFromMap(s.d.frames, null, a);
  eq(b.slice(0, 8).map(n => `${n.on}:${n.dur}:${n.midi}`), ['0:2:36', '2:2:36', '4:2:43', '6:2:43', '8:2:33', '10:2:33', '12:2:41', '14:2:41'],
    'liegender Ton alle zwei Schläge neu, A1 bis G#2');
  eq(b.length, 32, 'ganzer Song, danach nichts');
  // Kleines Tonbild von Hand, Schläge zu 0,5 s: E2 (40), dann E3 (52), ein Schlag Pause, ab Schlag 4 A1 mit neuem Einsatz auf 4+
  const beats = [0, 0.5, 1, 1.5, 2, 2.5], fr = A.bpTimeFrame(2.5), frames = [], onsets = [];
  for (let f = 0; f < fr; f++) {
    const t = A.bpFrameTime(f), row = new Float32Array(88), on = new Float32Array(88);
    if (t < 0.5) row[40 - 21] = 0.8; else if (t < 1) row[52 - 21] = 0.9; else if (t >= 1.5) row[33 - 21] = 0.7;
    if (t >= 1.75 && t < 1.8) on[33 - 21] = 0.9;
    frames.push(row); onsets.push(on);
  }
  const m = A.bassFromMap(frames, onsets, { beats, phase: 0, bpb: 4, chords: [] }, { maxLen: 4, lag: 0 });
  eq(m.map(n => `${n.on}:${n.dur}:${n.midi}`), ['0:3:40', '3:0.5:33', '3.5:1.5:33'],
    'Oktave zählt nicht; Lücke geschlossen; neuer Einsatz schlägt neu an');
  eq(A.bassFromMap(frames, onsets, { beats, phase: 0, bpb: 4, chords: [] }, { maxLen: 4, lag: 0, legato: 0 }).map(n => `${n.on}:${n.dur}`),
    ['0:2', '3:0.5', '3.5:1.5'], 'ohne Legato bleibt die Pause');
});

test('MP3: Töne packen und entpacken, Takte mit Bindung', () => {
  const notes = [{ on: 0, dur: 1, midi: 36 }, { on: 1, dur: 4, midi: 43 }, { on: 1, dur: 0.5, midi: 31 }, { on: 6 + 1 / 3, dur: 1 / 3, midi: 40 }];
  const s = A.packNotes(notes);
  eq(s.startsWith('n1:'), true);
  eq(A.readNotes(s).map(n => `${num(n.on)}+${num(n.dur)}:${n.midi}`), ['0+1:36', '1+0.5:31', '1+4:43', '6.333+0.333:40']);
  const u = A.unpackNotes(s, { num: 4, den: 4 });
  eq(u.count, 4);
  eq(u.bars.map(bar), ['0:C2/1 1:G1/0.5 1:G2/3', '0:G2/1~ 2.333:E2/0.333']);
  eq(A.unpackNotes(s, { num: 3, den: 4 }).bars.map(bar), ['0:C2/1 1:G1/0.5 1:G2/2', '0:G2/2~', '0.333:E2/0.333']);
  eq([A.readNotes(''), A.readNotes('n1:x y 0.0.10 0.1.zz'), A.readNotes('text')], [[], [], []], 'Unsinn wird übergangen');
  eq(A.packNotes([]), 'n1:');
});

test('MP3: notes-Spur übersteht Songliste und Teilen-Link', () => {
  const t = { kind: 'notes', name: 'Bass (aus MP3)', notes: A.packNotes([{ on: 0, dur: 1, midi: 36 }]), role: 'lh', octave: 0, offset: 2, draft: true, hint: 'Oktaven prüfen', active: true };
  eq(A.normState({ s: { title: 'M' }, t: [t] }).t, [t]);
  eq(A.cleanTrack(Object.assign({}, t, { text: 'weg' })), t, 'kein Text-Feld');
  eq('draft' in A.cleanTrack(Object.assign({}, t, { draft: 'ja' })), false, 'Rohentwurf nur als ja/nein');
  const raw = A.shareBytes({ s: { title: 'M' }, t: [t] });
  eq(A.decodeShare('#' + A.packShare(raw, zlib.deflateRawSync(raw))).t, [t]);
});

/* ---------- Offline-Speicher ---------- */
test('Offline: jede Datei in css/ und js/ steht in sw.js, jede Datei aus sw.js gibt es', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const list = JSON.parse(sw.slice(sw.indexOf('[', sw.indexOf('const FILES')), sw.indexOf('];', sw.indexOf('const FILES')) + 1).replace(/'/g, '"'));
  const walk = d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]) : [];
  // js/mp3/ (Worker) gehört dazu, lib/mp3/ (Modell) nicht: das hat einen eigenen Speicher
  const need = [...walk('css'), ...walk('js')].filter(f => !f.endsWith('.DS_Store'));
  eq(need.filter(f => !list.includes(f)), [], 'fehlen in sw.js');
  eq(list.filter(f => f !== './' && !fs.existsSync(path.join(root, f))), [], 'stehen in sw.js, gibt es aber nicht');
});

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
