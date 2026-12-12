// Lädt den reinen Rechenteil der Seite (zwischen /*PURE*/ und /*/PURE*/) ohne Browser.
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.split('/*PURE*/')[1].split('/*/PURE*/')[0];
const exStart = html.indexOf('const EXAMPLE = `');
const example = html.slice(exStart, html.indexOf('`;', exStart) + 2);

const NAMES = ['parseTextTab', 'textBars', 'mergeTracks', 'playOrder', 'expandBars', 'buildMusicXML', 'detectKey',
  'noteName', 'tuningFromLetters', 'tuningFromString', 'quantize', 'splitDur', 'restParts', 'transposeChord', 'transposeChords', 'tupletMarks', 'readGp', 'chordTones', 'voiceChord', 'parseChordSheet', 'chordBars', 'accompBar', 'tuneShift', 'EXAMPLE'];
// Je Funktion eine eigene Zeile, damit parallele Branches sich nicht in die Quere kommen
NAMES.push('buildMidi');
NAMES.push('barRhythmMap', 'setBarRhythm', 'barSources', 'BAR_RHYTHMS');
NAMES.push('normState', 'cleanRhythms', 'songName', 'readLib', 'migrateLegacy', 'makeBackup', 'readBackup', 'mergeSongs', 'fileRefs', 'fileId', 'b64enc', 'b64dec', 'whenText');

// Teilen per Link
NAMES.push('b64uEncode', 'b64uDecode', 'inflateRaw', 'cleanTrack', 'cleanState', 'shareBytes', 'packShare', 'decodeShare');

// Klavier-Modus
NAMES.push('harmonySegs', 'pianoMode', 'pedalMarks', 'pedalHold');

// Üben und Klavierklang
NAMES.push('playPlan', 'planBar', 'sampleFor', 'sectionRanges');

// Probenmodus
NAMES.push('pageBreaks', 'pageAt', 'zoomStep');

module.exports = new Function(code + '\n' + example + '\nreturn {' +
  NAMES.map(n => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(', ') + '};')();
