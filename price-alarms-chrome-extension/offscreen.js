"use strict";
// Builds a two-tone siren as a WAV in memory and loops it.
function sirenWav() {
  const rate = 22050, secs = 0.8, n = Math.floor(rate * secs);
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const f = i < n / 2 ? 1100 : 660;
    phase += (2 * Math.PI * f) / rate;
    const s = Math.sin(phase) >= 0 ? 0.85 : -0.85;
    v.setInt16(44 + i * 2, s * 32767, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
const el = new Audio(sirenWav());
el.loop = true;
el.volume = 1;
window.__audio = el;
el.play().catch(() => {
  try {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), lfo = ctx.createOscillator();
    const depth = ctx.createGain(), out = ctx.createGain();
    osc.type = "square"; osc.frequency.value = 880; lfo.type = "square"; lfo.frequency.value = 2.5;
    depth.gain.value = 220; out.gain.value = 0.9;
    lfo.connect(depth); depth.connect(osc.frequency); osc.connect(out); out.connect(ctx.destination);
    osc.start(); lfo.start();
  } catch (e) {}
});
