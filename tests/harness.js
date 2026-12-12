// Lädt den reinen Rechenteil der Seite (zwischen /*PURE*/ und /*/PURE*/) ohne Browser.
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.split('/*PURE*/')[1].split('/*/PURE*/')[0];
const exStart = html.indexOf('const EXAMPLE = `');
const example = html.slice(exStart, html.indexOf('`;', exStart) + 2);

const NAMES = ['parseTextTab', 'textBars', 'mergeTracks', 'playOrder', 'expandBars', 'buildMusicXML', 'detectKey',
  'noteName', 'tuningFromLetters', 'tuningFromString', 'quantize', 'splitDur', 'restParts', 'transposeChord', 'transposeChords', 'tupletMarks', 'readGp', 'chordTones', 'voiceChord', 'parseChordSheet', 'chordBars', 'accompBar', 'tuneShift', 'EXAMPLE',
  'normState', 'songName', 'readLib', 'migrateLegacy', 'makeBackup', 'readBackup', 'mergeSongs', 'fileRefs', 'fileId', 'b64enc', 'b64dec', 'whenText'];

module.exports = new Function(code + '\n' + example + '\nreturn {' +
  NAMES.map(n => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(', ') + '};')();
