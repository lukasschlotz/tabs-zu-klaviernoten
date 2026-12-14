/* Web Worker (Modul): MP3 → Tonbild (Basic Pitch über TensorFlow.js) → Töne, Tempo, Akkorde, Basslinie.
   Die Seite schickt den Song als Mono-Signal mit 22,05 kHz. Alles bleibt auf dem Gerät; die Daten bleiben hier,
   damit ein anderes Tempo oder eine andere Taktart schnell neu gerechnet ist.
   Nachrichten an den Worker: {type:'run', audio, backend?}, {type:'regrid', bpm?, bpb, phase?}, {type:'clear'}
   Antworten: {type:'progress', stage, p}, {type:'result', a, bass, ms}, {type:'error', msg} */
import * as tf from '../../lib/mp3/tf.fesm.min.js';
import { outputToNotesPoly, noteFramesToTime } from '../../lib/mp3/noten.js';
import { BP_SR, BP_HOP, onsetEnv, normEnv, analyseSong, bassLine, firstSound } from '../kern/mp3.js';

// Fenster und Überlappung wie @spotify/basic-pitch (inference.js)
const N_SAMPLES = BP_SR * 2 - BP_HOP, OVERLAP = 30 * BP_HOP, HOP_SIZE = N_SAMPLES - OVERLAP, HALF = 15;
// Töne für die Basslinie: nur die tiefe Lage (bis etwa G4), mindestens 8 Frames (knapp 0,1 s)
const BASS_OPT = {onset: 0.5, frame: 0.3, minLen: 8, minF: 30, maxF: 400};
let model = null, backend = '', data = null;
const progress = (stage, p) => self.postMessage({type: 'progress', stage, p});

async function load(want){
  if(model) return;
  progress('load', 0);
  try { if(!(await tf.setBackend(want || 'webgl'))) throw new Error('webgl'); } catch (e) { await tf.setBackend('cpu'); }
  await tf.ready(); backend = tf.getBackend();
  model = await tf.loadGraphModel(new URL('../../lib/mp3/modell/model.json', import.meta.url).href);
  progress('load', 1);
}
async function toneMap(x){
  const nFrames = Math.floor(x.length * Math.floor(BP_SR / BP_HOP) / BP_SR), frames = [], onsets = [];
  const wav = tf.concat1d([tf.zeros([OVERLAP / 2], 'float32'), tf.tensor(x)]);
  const windows = tf.expandDims(tf.signal.frame(wav, N_SAMPLES, HOP_SIZE, true, 0), -1);
  const n = windows.shape[0];
  let got = 0;
  try {
    for(let i = 0; i < n && got < nFrames; i++){
      const out = tf.tidy(() => {
        const r = model.execute(tf.slice(windows, i, 1), ['Identity_1', 'Identity_2']);
        return r.map(t => { const u = t.slice([0, HALF, 0], [-1, t.shape[1] - 2 * HALF, -1]); return u.reshape([u.shape[1], u.shape[2]]); });
      });
      const [f, o] = await Promise.all(out.map(t => t.data()));
      const rows = Math.min(out[0].shape[0], nFrames - got);
      out.forEach(t => t.dispose());
      for(let r = 0; r < rows; r++){ frames.push(f.slice(r * 88, r * 88 + 88)); onsets.push(o.slice(r * 88, r * 88 + 88)); }
      got += rows;
      progress('model', (i + 1) / n);
    }
  } finally { wav.dispose(); windows.dispose(); }
  return {frames, onsets};
}
function result(o, t0){
  const d = data, a = analyseSong({frames: d.frames, env: d.env, fps: d.fps, firstNote: d.first}, o);
  const bass = bassLine(d.notes, a);
  self.postMessage({type: 'result', a, bass, backend, ms: Math.round(performance.now() - t0)});
}

self.onmessage = async e => {
  const m = e.data, t0 = performance.now();
  try {
    if(m.type === 'clear'){ data = null; return; }
    if(m.type === 'regrid'){
      if(!data) throw new Error('Keine Auswertung vorhanden.');
      result({bpm: m.bpm || 0, bpb: m.bpb, phase: m.phase}, t0);
      return;
    }
    if(m.type === 'run'){
      data = null;
      await load(m.backend);
      const x = m.audio;
      const {frames, onsets} = await toneMap(x);
      progress('notes', 0);
      const o = BASS_OPT;
      const notes = noteFramesToTime(outputToNotesPoly(frames.map(r => Array.from(r)), onsets.map(r => Array.from(r)),
        o.onset, o.frame, o.minLen, true, o.maxF, o.minF, true, 11))
        .map(n => ({t: n.startTimeSeconds, d: n.durationSeconds, m: n.pitchMidi, a: n.amplitude}));
      progress('analyse', 0);
      // Einsatzkurven für Tempo und Taktanfang: alle Frequenzen und die tiefe Lage (Bass, Bassdrum)
      const env = onsetEnv(x, BP_SR, {n: 1024, hop: 220, bands: [[0, BP_SR / 2], [30, 150]]});
      data = {frames, notes, env: env.env.map(c => normEnv(c, env.fps)), fps: env.fps, first: firstSound(frames)};
      result({bpb: m.bpb}, t0);
    }
  } catch (err) {
    self.postMessage({type: 'error', msg: String(err && err.message || err)});
  }
};
