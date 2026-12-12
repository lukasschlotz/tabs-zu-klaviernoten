// Aufruf: node tests/run.js   (ohne Abhängigkeiten; Guitar-Pro-Tests nutzen lib/alphaTab.min.js)
const A = require('./harness.js');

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

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
