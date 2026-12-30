// Speech to text that runs on this computer. The sound never leaves it. Model is Moonshine tiny (MIT).
importScripts("ort.wasm.min.js");
const at = f => new URL(f, self.location).href;
let enc, dec, words, busy = false, next = null;
async function load() {
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: at("ort-wasm-simd-threaded.mjs") }; // the engine is stored zipped to save room
  ort.env.wasm.wasmBinary = await new Response((await fetch(at("engine.bin"))).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const get = async f => { const r = await fetch(at(f)); if (!r.ok) throw Error(f + " " + r.status); return r; };
  const [e, d, t] = await Promise.all([get("enc.bin").then(r => r.arrayBuffer()), get("dec.bin").then(r => r.arrayBuffer()), get("tokens.txt").then(r => r.text())]);
  const o = { executionProviders: ["wasm"] };
  enc = await ort.InferenceSession.create(new Uint8Array(e), o); dec = await ort.InferenceSession.create(new Uint8Array(d), o);
  words = []; for (const l of t.split("\n")) { const m = l.match(/^(\S+)\s+(\d+)\s*$/); if (m) words[+m[2]] = Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)); }
}
const i64 = (a, d) => new ort.Tensor("int64", BigInt64Array.from(a, BigInt), d);
async function hear(a) {
  const n = a.length, h = (await enc.run({ input_values: new ort.Tensor("float32", a, [1, n]), attention_mask: new ort.Tensor("int64", new BigInt64Array(n).fill(1n), [1, n]) })).last_hidden_state;
  const past = {}; for (const k of dec.inputNames) if (k.startsWith("past")) past[k] = new ort.Tensor("float32", new Float32Array(0), [1, 8, 0, 36]);
  const mask = new ort.Tensor("int64", new BigInt64Array(h.dims[1]).fill(1n), [1, h.dims[1]]); let cur = 1, use = false; const out = [];
  for (let s = Math.ceil(n / 16000 * 7) + 8; s > 0; s--) {
    const r = await dec.run({ encoder_attention_mask: mask, input_ids: i64([cur], [1, 1]), encoder_hidden_states: h, use_cache_branch: new ort.Tensor("bool", [use], [1]), ...past });
    const L = r.logits.data; let b = 0; for (let i = 1; i < L.length; i++) if (L[i] > L[b]) b = i;
    if (b === 2) break; out.push(b); cur = b;
    for (const k in past) if (!(use && k.includes(".encoder."))) past[k] = r[k.replace("past_key_values", "present")];
    use = true;
  }
  const len = out.reduce((s, i) => s + (words[i]?.length ?? 0), 0), buf = new Uint8Array(len); let p = 0; for (const i of out) if (words[i]) { buf.set(words[i], p); p += words[i].length; }
  return new TextDecoder().decode(buf).replace(/▁/g, " ").trim();
}
const ready = load().then(() => postMessage({ ready: true }), e => postMessage({ error: String(e?.message ?? e) }));
async function pump() { if (busy || !next) return; busy = true; const j = next; next = null; try { await ready; const t0 = performance.now(), text = await hear(j.audio); postMessage({ id: j.id, text, last: j.last, ms: performance.now() - t0 }); } catch (e) { postMessage({ id: j.id, text: "", last: j.last, error: String(e?.message ?? e) }); } busy = false; pump(); }
onmessage = e => { if (next?.last && !e.data.last) return; next = e.data; pump(); };
