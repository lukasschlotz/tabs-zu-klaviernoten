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

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
