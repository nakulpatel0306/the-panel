// Voices that run on this computer, for the desktop window where Claude's own voices aren't offered.
// It has the same shape as Claude's tts (add, speak, stop, setRate, onLine, onState), so the rest of the app can't tell.
// kind is light (in the page) or real (beside it, natively). Voices are asked for by name, like MILO.
function localVoice({ kind = "light", make = () => new Worker("voice/voice.js"), onReady, onTrouble, onSlow } = {}) {
  const RATE = 24000, real = kind === "real", who = Object.fromEntries(Object.entries(CAST).map(([k, c]) => [k, c[kind]])), slow = { 2: .93, 4: 1, 7: .84, 3: .97, 6: .96 };
  let quiet = null, crew = [], dead = false, many = false, ctx, rate = 1.1, gen = 1, job = 0, lines = [], jobs = new Map(), until = 0, live = new Set(), state = "idle", lastVoice = null, heard = 0, spent = 0;
  const on = { line: [], state: [] }, tell = (s, reason) => { if (s === state && s !== "idle") return; state = s; on.state.forEach(f => f({ state: s, reason })); };
  function hire() {
    const k = { w: make(), load: 0, ok: false }; crew.push(k); k.w.onerror = e => lose(k, e.message || "the voices did not load");
    k.w.onmessage = ({ data: m }) => {
      if (m.ready) { k.ok = true; return onReady?.(crew.length); } if (m.failed) return lose(k, m.failed); if (m.trouble) return onTrouble?.(m.trouble);
      if (m.job < 0) return trials.get(m.job)?.(m); const c = jobs.get(m.job); jobs.delete(m.job); k.load = Math.max(0, k.load - 1); if (!c || m.gen !== gen) return; c.audio = m.audio; heard += m.audio.length / RATE; spent += m.ms / 1000; play();
      if (!real && !many && heard > 4 && spent / heard > .5 && (navigator.hardwareConcurrency ?? 4) >= 6) { many = true; onSlow?.(); hire(); } // a second one, so they never pause mid talk
    };
    k.w.postMessage({ names: Object.values(who), kind });
  }
  function boot(two) { if (dead || crew.length) return; hire(); if (two) { many = true; hire(); } }
  function lose(k, why) { k.w.terminate(); crew = crew.filter(x => x !== k); if (!crew.length) die(why); else onTrouble?.(why); }
  function die(why) { dead = true; onTrouble?.(why); const l = lines; lines = []; l.forEach(x => x.no({ code: "unavailable", message: why })); tell("idle", "unavailable"); }
  // Says two lines silently and times them: seconds of work for each second of speech.
  const trials = new Map(); let tn = 0, nap;
  const once = text => new Promise(ok => { const j = --tn; trials.set(j, m => { trials.delete(j); ok(m.ms / 1000 / Math.max(.5, m.audio.length / RATE)); }); crew[0].w.postMessage({ job: j, gen: 1e9, text, voice: who.MILO, speed: 1 }); });
  async function trial() { const a = await once("Okay, give me one second."), b = await once("Three things are due today, and one of them matters more than the rest."); return [a, b].map(x => +x.toFixed(2)); }
  // Short pieces first, so the first words come out quickly.
  // The real voices get whole lines, because they need the next words to get the tune right. Only the first line of an answer is cut, so it starts fast.
  function pieces(t, first) {
    if (real) { t = t.replace(/\s+/g, " ").trim(); const m = first && t.length > 90 && t.match(/^(.{14,80}?[.!?])\s+(.+)$/); return m ? [m[1], m[2]] : t ? [t] : []; }
    const out = []; for (const s of t.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/)) { const last = out.at(-1); if (last && last.length < 22) out[out.length - 1] = last + " " + s; else out.push(s); }
    return out.flatMap(s => s.length < 190 ? [s] : s.split(/(?<=,)\s+/).reduce((a, p) => { if (a.length && (a.at(-1) + p).length < 170) a[a.length - 1] += " " + p; else a.push(p); return a; }, []));
  }
  // Plays what is ready, in order, and never jumps ahead of a piece that isn't.
  function play() {
    ctx ??= new AudioContext({ sampleRate: RATE }); if (ctx.state === "suspended") ctx.resume().catch(() => {});
    for (const l of lines) {
      for (const c of l.parts) {
        if (c.played) continue; if (!c.audio) return; c.played = true; const first = c === l.parts[0], end = c === l.parts.at(-1), g = gen, gap = !first ? (real ? .16 : .1) : l.quick ? .02 : (lastVoice && lastVoice !== l.voice ? .16 : .3) + Math.random() * .16;
        const start = Math.max(ctx.currentTime + .03, until + gap); lastVoice = l.voice;
        if (c.audio.length) { const b = ctx.createBuffer(1, c.audio.length, RATE); b.copyToChannel(c.audio, 0); const s = ctx.createBufferSource(); s.buffer = b; s.connect(quiet ? quiet : ctx.destination); s.start(start); live.add(s); s.onended = () => live.delete(s); }
        until = start + c.audio.length / RATE; c.audio = null;
        const wait = t => Math.max(0, (t - ctx.currentTime) * 1000);
        if (first) setTimeout(() => { if (g === gen) { tell("speaking"); on.line.forEach(f => f({ line: 0, id: l.id })); } }, wait(start));
        if (end) setTimeout(() => { if (g !== gen) return; lines = lines.filter(x => x !== l); l.ok({ playedMs: 0 }); if (!lines.length) { lastVoice = null; tell("idle", "completed"); } }, wait(until) + 30);
      }
    }
  }
  function add(what, o = {}) {
    if (dead) return Promise.reject({ code: "unavailable", message: "no voices" }); boot(); clearTimeout(nap); if (real) nap = setTimeout(() => { if (!lines.length) { crew.forEach(k => k.w.terminate()); crew = []; } }, 25 * 60e3); // give the memory back when nobody has talked for a while
    if (state === "idle") tell("starting");
    return Promise.all((typeof what === "string" ? [{ text: what, voice: o.voice }] : what).map(l => new Promise((ok, no) => {
      const voice = who[l.voice] ?? who.MILO, line = { id: l.id, voice, ok, no, quick: /^(mm|mhm|yeah|yep|wait|hmm|oh|okay|right|no|nah|exactly|ha|true|same|fair|hold on)\b/i.test(l.text), parts: pieces(l.text, !lines.length).map(text => ({ text })) }; if (!line.parts.length) return ok({ playedMs: 0 }); lines.push(line);
      for (const p of line.parts) { jobs.set(++job, p); const k = crew.filter(k => k.ok).sort((a, b) => a.load - b.load)[0] ?? crew[0]; k.load++; k.w.postMessage({ job, gen, text: p.text, voice, speed: +((l.rate ?? o.rate ?? rate) * (real ? .95 * (CAST[l.voice]?.pace ?? 1) : slow[voice] ?? 1) * (.98 + Math.random() * .05)).toFixed(3) }); }
    }))).then(() => ({ playedMs: 0 }));
  }
  async function stop(reason = "stopped") { gen++; crew.forEach(k => { k.w.postMessage({ drop: gen }); k.load = 0; }); jobs.clear(); live.forEach(s => { try { s.stop(); } catch { /* already over */ } }); live.clear(); until = 0; lastVoice = null; const l = lines; lines = []; l.forEach(x => x.no({ code: "stopped", reason })); if (state !== "idle") tell("idle", reason); }
  return { local: true, kind, boot, trial, quit() { crew.forEach(k => k.w.terminate()); crew = []; }, warm: boot, mute() { ctx ??= new AudioContext({ sampleRate: RATE }); quiet = ctx.createGain(); quiet.gain.value = 0; quiet.connect(ctx.destination); }, add, speak: async (w, o) => { if (lines.length) await stop("replaced"); return add(w, o); }, stop, setRate: async r => { rate = r; }, onLine: f => { on.line.push(f); }, onState: f => { on.state.push(f); }, cost: () => heard ? spent / heard : 0 };
}
