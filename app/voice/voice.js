// Turns words into speech on this computer, in the page itself. The model is KittenTTS nano (Apache 2.0). It covers for the real voices until they are set up. Number cleanup follows kokoro-js (Apache 2.0).
importScripts("../ear/ort.wasm.min.js");
const at = f => new URL(f, self.location).href;
let model, sounds, say, styles = {}, gen = 0, chain;
async function load(names) {
  const buf = async f => { const r = await fetch(at(f)); if (!r.ok) throw Error(f + " " + r.status); return r.arrayBuffer(); };
  const [map, ph, st, m, eng] = await Promise.all([fetch(at("../light/sounds.json")).then(r => r.json()), import(at("phonemizer.js")), buf("../light/voices.bin"), buf("../light/m8.bin"), fetch(at("../ear/engine.bin")).then(r => new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())]);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: at("../ear/ort-wasm-simd-threaded.mjs") }; ort.env.wasm.wasmBinary = eng;
  sounds = map; say = ph.phonemize; const v = new Float32Array(st); for (const n of names) styles[n] = v.subarray(+n * 400 * 256, (+n + 1) * 400 * 256);
  model = await ort.InferenceSession.create(new Uint8Array(m), { executionProviders: ["wasm"] });
}
const year = e => { if (e.includes(".")) return e; if (e.includes(":")) { const [h, m] = e.split(":").map(Number); return m === 0 ? `${h}` : m < 10 ? `${h} oh ${m}` : `${h} ${m}`; } const y = parseInt(e.slice(0, 4), 10); if (y < 1100 || y % 1000 < 10) return e; const l = e.slice(0, 2), r = parseInt(e.slice(2, 4), 10), s = e.endsWith("s") ? "s" : ""; if (y % 1000 >= 100) { if (r === 0) return `${l} hundred${s}`; if (r < 10) return `${l} oh ${r}${s}`; } return `${l} ${r}${s}`; };
const money = e => { const u = e[0] === "$" ? "dollar" : "pound"; if (isNaN(Number(e.slice(1)))) return `${e.slice(1)} ${u}s`; if (!e.includes(".")) return `${e.slice(1)} ${u}${e.slice(1) === "1" ? "" : "s"}`; const [a, b] = e.slice(1).split("."), n = parseInt(b.padEnd(2, "0"), 10); return `${a} ${u}${a === "1" ? "" : "s"} and ${n} cents`; };
const tidy = t => t.replace(/[‘’]/g, "'").replace(/[“”"()]/g, " ").replace(/\s*[—–]\s*/g, ", ").replace(/\bvs\.?\b/gi, "versus").replace(/&/g, " and ").replace(/%/g, " percent").replace(/\+/g, " plus ").replace(/\//g, " ").replace(/\bMr\./g, "Mister").replace(/\bDr\./g, "Doctor").replace(/\betc\./gi, "etcetera")
  .replace(/\b(1[0-2]|[1-9])(?::([0-5]\d))? ?([ap])\.?m\b\.?/gi, (m, h, n, p) => `${n ? year(h + ":" + n) : h} ${p.toUpperCase()} M`).replace(/\d*\.\d+|\b\d{4}s?\b|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g, year).replace(/(?<=\d),(?=\d)/g, "").replace(/[$£]\d+(?:\.\d+)?/g, money).replace(/\d*\.\d+/g, e => { const [a, b] = e.split("."); return `${a} point ${b.split("").join(" ")}`; }).replace(/(?<=\d)-(?=\d)/g, " to ").replace(/\s+/g, " ").trim();
async function toSounds(text) {
  let out = ""; for (const p of tidy(text).split(/(\s*[;:,.!?…]+\s*)/)) out += /^\s*[;:,.!?…]+\s*$/.test(p) ? p : p.trim() ? (await say(p, "en-us")).join(" ") : p;
  return out.trim();
}
// Cuts the quiet ends and brings every voice to the same loudness.
function polish(w) {
  let a = 0, b = w.length - 1; while (a < b && Math.abs(w[a]) < .012) a++; while (b > a && Math.abs(w[b]) < .012) b--; a = Math.max(0, a - 960); b = Math.min(w.length, b + 1900); const o = w.slice(a, b);
  let s = 0, n = 0, top = 0; for (const v of o) { const x = Math.abs(v); if (x > .02) { s += v * v; n++; } if (x > top) top = x; } const g = Math.min(.13 / Math.sqrt(s / Math.max(1, n) || 1), .95 / (top || 1)); for (let i = 0; i < o.length; i++) o[i] *= g; return o;
}
async function speak({ text, voice, speed }) {
  const ids = [...await toSounds(text)].map(c => sounds[c]).filter(i => i != null).slice(0, 395); if (!ids.length) return new Float32Array(0);
  const st = styles[voice], k = Math.min(ids.length, st.length / 256 - 1) * 256, t = [0, ...ids, 10, 0];
  const r = await model.run({ input_ids: new ort.Tensor("int64", BigInt64Array.from(t, BigInt), [1, t.length]), style: new ort.Tensor("float32", st.slice(k, k + 256), [1, 256]), speed: new ort.Tensor("float32", [speed], [1]) });
  return polish(r[model.outputNames[0]].data);
}
onmessage = ({ data: m }) => {
  if (m.names) { chain = load(m.names).then(() => postMessage({ ready: true })); chain.catch(e => postMessage({ failed: String(e?.message ?? e).slice(0, 200) })); return; }
  if (m.drop) { gen = m.drop; return; }
  chain = chain.then(async () => { if (m.gen < gen) return; const t = performance.now(); let audio; try { audio = await speak(m); } catch (e) { audio = new Float32Array(0); postMessage({ trouble: String(e?.message ?? e).slice(0, 160) }); } postMessage({ job: m.job, gen: m.gen, audio, ms: performance.now() - t }, [audio.buffer]); }, () => {});
};
