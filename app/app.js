{
const $ = id => document.getElementById(id), body = document.body, ids = Object.keys(CAST);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("panel." + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("panel." + k, JSON.stringify(v)); } catch { /* private window */ } } };
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const S = { awake: false, to: null, active: null, listener: null, busy: false, live: false, armed: false, level: 0, lines: [], notes: [], tasks: [], days: {}, files: [], about: "", raw: {}, hands: [], tab: "today", open: false, view: "full", widget: false, clear: false, byVoice: false, openTask: null,
  voice: store.get("voice", true), rate: store.get("rate", 1.1), macVoice: true, follow: false, wantMac: store.get("wantMac", false), handsOn: store.get("hands", true), pings: store.get("pings", true), talkBack: store.get("talkBack", true), timer: store.get("timer", null) };
const QUIET = location.hash === "#quiet"; if (QUIET) S.voice = false; // a try-out that saves nothing and makes no sound
let tts, ear, sample, limits, mcp, db, desktop, ctl, cfg = { cals: ME.calendars, sheets: ME.sheets }, ready, seq = 0, capQ = [], capOn = false, capTimer, runs = [], loadedAt = 0, waiting = new Map(), after = [], inApp = false, mac = null, real = null;
const use = n => Promise.resolve(window.claude?.use?.(n)).catch(() => null);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, fn, cls = "pill") => { const b = el("button", cls, label); b.type = "button"; b.onclick = fn; return b; };
const link = (label, href, cls) => { const a = el("a", cls, label); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a; };
function tip(t, ms = 9000, act) { const p = $("tip"); clearTimeout(tip.t); p.replaceChildren(); if (t) { p.append(el("span", "", t)); if (act) p.append(btn(act[0], () => { act[1](); tip(""); }, "")); tip.t = setTimeout(() => tip(""), ms); } fit(); }

/* ---------- the five, drawn ---------- */
const FR = 24, COLS = 6, CELL = 300, art = {};
for (const id of ids) {
  const c = CAST[id], b = el("button", "ch"), cv = el("canvas");
  b.type = "button"; b.style.setProperty("--k", c.color); b.dataset.id = id; b.title = `${c.name}. ${c.role}`; b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", `${c.name}, ${c.role}`);
  b.append(cv, el("span", "nm", c.name), el("small", "", c.role)); $("cast").append(b);
  const img = new Image(); img.src = `${id.toLowerCase()}.webp`;
  art[id] = { b, cv, g: cv.getContext("2d"), img, gx: 0, gy: 0, blink: 0, next: 2 + Math.random() * 4, off: Math.random() * 9 };
  b.onclick = () => tapCast(id);
}
function lookAt(id, t) {
  const i = ids.indexOf(id), at = k => { const j = ids.indexOf(k); return j < 0 ? [0, 0] : [Math.sign(j - i) * Math.min(1, .55 + .25 * Math.abs(j - i)), .1]; };
  if (S.live) return [0, .55];
  if (S.active === id) return S.listener && CAST[S.listener] ? at(S.listener) : [Math.sin(t * .7 + i) * .15, .15];
  if (S.active) return at(S.active);
  if (S.to && S.to !== id) return at(S.to);
  return [Math.sin(t * .35 + i * 1.9) * .55, Math.sin(t * .23 + i) * .3];
}
// Light on black glass. mode is sleep, idle, talk, think or hear.
function drawFace(g, x, y, W, c, { mode = "idle", gx = 0, gy = 0, lid = 1, t = 0, soft = false, level = 0 } = {}) {
  g.save(); g.shadowColor = c; g.shadowBlur = W * .045; g.fillStyle = "#fff"; g.strokeStyle = "#fff";
  const pill = (cx, cy, w, h) => { g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, Math.min(w, h) / 2); g.fill(); };
  const twice = f => { f(); g.globalAlpha *= .6; f(); }; // drawn twice so the glow is strong
  if (mode === "sleep") { g.globalAlpha = .4 + .18 * Math.sin(t * 1.4); for (const k of [-1, 1]) pill(x + k * W * .075, y, W * .07, W * .012); }
  else if (mode === "think") twice(() => { for (let i = 4; i >= 0; i--) { const al = g.globalAlpha; g.globalAlpha = al * (1 - i * .19); pill(x + Math.sin(t * 3.4 - i * .16) * W * .115, y, W * .06, W * .022); g.globalAlpha = al; } });
  else if (mode === "hear") twice(() => { for (const k of [-1, 1]) { g.lineWidth = W * .016; g.beginPath(); g.arc(x + k * W * .075, y, W * (.026 + .004 * Math.sin(t * 6) + .016 * level), 0, 7); g.stroke(); } });
  else if (mode === "talk") twice(() => { for (const k of [-1, 1]) for (const b of [-1, 0, 1]) { const v = .35 + .65 * Math.abs(Math.sin(t * (9 + b * 2.3) + k * 1.1 + b * 2) * Math.sin(t * 4.1 + b)); pill(x + k * W * .08 + b * W * .024 + gx * W * .035, y + gy * W * .012, W * .014, W * .088 * v); } });
  else twice(() => { for (const k of [-1, 1]) pill(x + k * W * .072 + gx * W * .055, y + gy * W * .018, W * .044, W * (soft ? .046 : .074) * Math.max(.12, lid)); });
  g.restore();
}
let lastDraw = 0;
function draw(ms) {
  requestAnimationFrame(draw);
  const gap = calm ? 300 : S.active || S.busy || S.live ? 16 : S.awake ? 40 : 90;
  if (ms - lastDraw < gap) return; lastDraw = ms;
  const t = ms / 1000;
  for (const id of ids) {
    const a = art[id], g = a.g, W = a.cv.width; if (!a.img.complete || !a.img.naturalWidth) continue;
    const talk = S.active === id, f = calm ? 0 : Math.floor((t * (S.awake ? (talk ? 9 : 6) : 3) + a.off) % FR), beat = talk && !calm ? Math.max(0, Math.sin(t * 9 + a.off) * .5 + Math.sin(t * 5.3) * .4) : 0;
    const [lx, ly] = lookAt(id, t); a.gx += (lx - a.gx) * .16; a.gy += (ly - a.gy) * .16;
    if (t > a.next) { a.blink = 1; a.next = t + 2.4 + Math.random() * 4; } a.blink = Math.max(0, a.blink - .13);
    const br = calm ? 0 : Math.sin(t * (S.awake ? 1.9 : 1) + a.off) * .012, sy = 1 + br + beat * .012, sx = 1 - br - beat * .006, z = CAST[id].zoom;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W);
    g.translate(W / 2, W * .52); g.scale(sx * z, sy * z); g.translate(-W / 2, -W * .52);
    g.drawImage(a.img, (f % COLS) * CELL, Math.floor(f / COLS) * CELL, CELL, CELL, 0, 0, W, W);
    const tr = CAST[id].track, [ex, ey] = tr[f % tr.length], lid = 1 - Math.sin(Math.min(1, a.blink) * Math.PI);
    drawFace(g, ex * W, ey * W, W, CAST[id].color, { mode: !S.awake ? "sleep" : S.live || S.armed ? "hear" : talk ? "talk" : S.busy && !S.active ? "think" : "idle", gx: a.gx, gy: a.gy, lid, t: t + a.off, soft: !!S.active, level: S.level });
  }
}
requestAnimationFrame(draw);

/* ---------- the bubble ---------- */
let foldTimer;
function fold(ms) { clearTimeout(foldTimer); if (S.widget && ms) foldTimer = setTimeout(() => { if (!talking() && !S.live && !$("bubble").matches(":hover")) { $("bubble").classList.remove("keep"); fit(); } else fold(4000); }, ms); }
function acts(list = []) { $("acts").replaceChildren(...list); fit(); }
function bubble(text, { w, t, dots, buttons, keep } = {}) {
  const c = CAST[w], bb = $("bubble"), st = $("stage");
  st.style.setProperty("--c", c ? c.color : "#8e88a8"); st.classList.toggle("lit", !!c); bb.classList.toggle("none", !c); bb.classList.toggle("keep", !!(text || dots || keep)); clearTimeout(foldTimer);
  if (c && !S.widget) { const r = art[w].cv.getBoundingClientRect(), o = bb.getBoundingClientRect(), s = st.getBoundingClientRect(); if (o.width) { st.style.setProperty("--gx", r.left + r.width / 2 - s.left + "px"); bb.style.setProperty("--x", Math.max(34, Math.min(o.width - 34, r.left + r.width / 2 - o.left)) + "px"); } }
  $("who").textContent = c ? (CAST[t] ? `${c.name} to ${CAST[t].name}` : c.name) : "";
  $("line").textContent = text; $("line").scrollTop = 0;
  if (dots) { const d = el("span", "dots"); d.append(el("i"), el("i"), el("i")); $("line").append(d); }
  acts(buttons);
}
function setActive(l) {
  S.active = l?.w ?? null; S.listener = l?.t ?? null; body.classList.toggle("quiet", !!l);
  for (const id of ids) art[id].b.classList.toggle("on", id === S.active);
  if (l) bubble(l.x, { w: l.w, t: l.t }); sendIcon();
}
const talking = () => S.busy || S.active || capOn || capQ.length;
function sendIcon() {
  const stop = !!talking(); $("say").classList.toggle("stop", stop); $("say").classList.toggle("has", !!$("txt").value.trim() || S.files.length > 0); body.classList.toggle("busy", !!S.busy); $("send").setAttribute("aria-label", stop ? "Stop" : "Send");
  $("send").firstElementChild.innerHTML = stop ? '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>' : '<path d="M12 19V5M6 11l6-6 6 6"/>'; fit();
}

$("huddle").onclick = () => ask(null, HUDDLE);
const vo = w => tts?.local ? w : CAST[w].voice, lineOf = (w, t, x) => ({ w, t, x, at: Date.now() });
function sayLocal(w, x) { if (!x) return; const l = lineOf(w, "YOU", x); record(l); speakLine(l); }

/* ---------- speaking ---------- */
function speakLine(l) {
  l.id = "l" + ++seq; waiting.set(l.id, l);
  // While the good voices load, lines wait for them instead of starting in a different one.
  if (held.length || (S.voice && !tts && !S.wantMac && S.source === "loading")) { held.push(l); if (held.length === 1) release(Date.now()); return; }
  sayNow(l);
}
const held = [];
function release(since) {
  if (S.source === "loading" && !tts && S.voice && Date.now() - since < 15000) return setTimeout(release, 120, since);
  for (const l of held.splice(0)) if (waiting.has(l.id)) sayNow(l);
}
function sayNow(l) {
  if (S.voice && tts) tts.add([{ text: l.x, voice: vo(l.w), id: l.id, gapBeforeMs: 120 }], { language: "en", rate: S.rate }).then(() => { waiting.delete(l.id); if (tts?.cost) note("voiceCost", +tts.cost().toFixed(2)); }, e => ttsFail(e, l));
  else { capQ.push(l); pump(); }
}
function ttsFail(e, l) {
  if (!waiting.has(l.id)) return; waiting.delete(l.id);
  if (e?.code === "stopped") return; note("tts", e?.code);
  if (e?.code === "not_granted") { tts = null; S.macVoice = false; tip("Voices are off for this app, so they'll type instead."); } else if (e?.code === "unavailable") { tts = null; tip("The built-in voices didn't load, so this is your Mac's voice for now."); }
  else if (e?.code === "rate_limited") tip("That's a lot of talking for one hour. They'll type for now.");
  capQ.push(l); pump();
}
// Only American voices, and never the novelty ones. Samantha is on every Mac.
function macVoice(w) {
  const all = speechSynthesis.getVoices().filter(v => /^en[-_]US/i.test(v.lang)), named = n => all.find(v => v.name.startsWith(n) && /enhanced|premium/i.test(v.name)) ?? all.find(v => v.name.startsWith(n));
  return [...CAST[w].mac, "Samantha"].map(named).find(Boolean) ?? all[0];
}
function pump() {
  if (capOn) return; const l = capQ.shift();
  if (!l) { setActive(null); return finished(); }
  capOn = true; setActive(l); waiting.delete(l.id);
  const next = () => { clearTimeout(capTimer); if (!capOn) return; capOn = false; pump(); };
  if (S.voice && !tts && S.macVoice && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(l.x); u.voice = macVoice(l.w) ?? null; u.rate = S.rate; u.onend = u.onerror = next; speechSynthesis.speak(u); capTimer = setTimeout(next, 4000 + l.x.length * 110); }
  else capTimer = setTimeout(next, 1100 + l.x.length * 48);
}
function hush() { ctl?.abort(); capQ = []; capOn = false; clearTimeout(capTimer); waiting.clear(); after = []; window.speechSynthesis?.cancel(); tts?.stop().catch(() => {}); S.busy = false; setActive(null); fold(3000); }
function finished() {
  if (S.busy || S.active || capQ.length || capOn || waiting.size) return;
  const f = after; after = []; f.forEach(x => x()); sendIcon(); if (!f.length) return;
  if (S.byVoice && S.voice && S.talkBack && ear?.canReopen && !$("acts").childElementCount) { S.follow = true; listen(6000); } // keep the conversation going
  fold($("acts").childElementCount ? 45000 : 9000);
}

/* ---------- asking ---------- */
const nowText = () => new Date().toLocaleString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
function record(l) { S.lines.push(l); saveLine(l); if (S.tab === "talk") paneTalk(); }
const WHY = { not_granted: "Claude is off for this app. Turn it on in the app's Permissions menu.", rate_limited: "You've hit a usage limit for now. Try again in a bit.", session_expired: "Sign in to Claude again, then try once more.", prompt_too_large: "That's too much at once. Try a smaller file." };
// What today cost. About four letters to a token, close enough to see the shape of it.
const useKey = () => "use." + dayKey(); function used(f) { const u = store.get(useKey(), { asks: 0, calls: 0, tok: 0, free: 0, noise: 0 }); if (f) { f(u); store.set(useKey(), u); } return u; }
const free = () => used(u => u.free++);
const LOOKS = /^(find|list|read|projects|status)$/i, fetches = r => /^(need|news|weather|lookup)$/.test(r.kind) || (r.kind === "mac" && LOOKS.test(r.p[0]));
const HOLD = ["Mm, one sec.", "Hmm, let me think.", "Okay, give me a sec.", "Right, hang on.", "Yeah, one second."];
// One question can take up to four rounds. They answer, fetch what is missing, then finish. Each round sends only the facts the words call for.
async function ask(said, topic, voice = false, o = {}) {
  if (S.live) ear?.cancel(); hush(); wake(); S.byVoice = voice; S.follow = false;
  const to = o.to ?? S.to, files = S.files; S.files = []; tray();
  if (!said && files.length && !topic) said = "Have a look at this and tell me what matters. If it has dates or deadlines, offer them as tasks.";
  if (said && !o.quietly) record({ w: "YOU", t: to ?? "ALL", x: said + (files.length ? ` (with ${files.map(f => f.name).join(", ")})` : ""), at: Date.now() });
  S.busy = true; bubble("", { dots: true }); sendIcon();
  sample ??= await use("sample"); if (!sample) { S.busy = false; sendIcon(); return bubble("I can't reach Claude from here. Open this page on claude.ai or in the Claude desktop app.", { keep: true }); }
  limits ??= await sample.limits().catch(() => ({}));
  const needs = pickNeeds(said, topic), before = S.lines.slice(said && !o.quietly ? -13 : -12, said && !o.quietly ? -1 : undefined), lastSaid = before.filter(l => l.w === "YOU").at(-1)?.x ?? "", words = `${said ?? ""} ${topic ?? ""} ${said && said.length < 40 ? lastSaid : ""}`;
  if (said && said.length < 40 && !needs.length) needs.push(...pickNeeds(lastSaid)); // a short reply belongs to what came before it
  const old = Date.now() - loadedAt; if (old > 10 * 60e3) { const p = loadData(); if (needs.length && old > 45 * 60e3) await Promise.race([p, new Promise(ok => setTimeout(ok, loadedAt ? 4000 : 7000))]); }
  const my = ctl = new AbortController(), kept = [], earlier = []; let who = to ?? "MILO", results = o.results ?? "", got = 0;
  const hold = voice && S.voice && (tts || S.macVoice) ? setTimeout(() => { if (!got && !my.signal.aborted && S.busy && Math.random() < .75) speakLine(lineOf(who, "YOU", HOLD[Math.floor(Math.random() * HOLD.length)])); }, 1700) : 0;
  const pics = files.filter(f => f.blob).map(f => f.blob).slice(0, limits.images?.maxCount ?? 0);
  const history = before.map(h => ({ ...h, x: h.x.slice(0, h.w === "YOU" ? 500 : 260) }));
  used(u => u.asks++);
  try {
    for (let round = 1; round <= 4; round++) {
      const read = rowReader(), rows = []; let here = 0;
      const eat = (text, last) => { if (my.signal.aborted) return; for (const x of read(text, last)) if (x.kind === "line") { clearTimeout(hold); got++; here++; who = x.w; const l = lineOf(x.w, x.t, x.x); earlier.push(l); record(l); speakLine(l); } else rows.push(x); };
      const prompt = buildPrompt({ about: S.about, notes: S.notes.map(n => n.text), data: [brief(S.raw, S.tasks), describe(S.raw, needs, { days: daysText() })].filter(Boolean).join("\n\n"), tasks: taskText(S.tasks, 25), files, history, said, to, topic, now: nowText(), mac: !!mac, teach: needs.includes("teach"), guide: needs.includes("guide"), earlier, results, wants: words });
      const opts = { cache: false, signal: my.signal, onText: ({ text }) => eat(text, false) }; if (pics.length) opts.images = pics;
      const { text } = await sample(prompt, opts); eat(text, true); if (my.signal.aborted) return; used(u => { u.calls++; u.tok += Math.round((prompt.length + text.length) / 4); });
      const more = rows.filter(fetches), rest = rows.filter(x => !fetches(x));
      if (!here && round === 1 && !more.length) { const x = text.replace(/^[A-Z]+:.*$/gm, "").trim().slice(0, 600) || (rest.length ? "Done." : "Lost my train of thought. Say that again?"); sayLocal(who, x); }
      for (const x of rest) if (x.kind === "mac") await macRow(x, who, kept); else kept.push(x);
      if (!more.length) break; if (round === 4) { sayLocal(who, "That's as far as I got. Want me to keep digging?"); break; }
      const back = []; for (const x of more.slice(0, 5)) { back.push(await fetchRow(x, needs, kept).catch(e => `${x.kind.toUpperCase()} did not work. ${e?.said ?? "It could not be reached."}`)); if (my.signal.aborted) return; } tip(""); results = (results + "\n\n" + back.filter(Boolean).join("\n\n")).trim().slice(-24000);
    }
  } catch (e) { clearTimeout(hold); if (my.signal.aborted) return; const why = WHY[e?.code] ?? "That one didn't go through. Try again."; note("ask", e?.code ?? String(e?.message ?? e).slice(0, 80)); if (!got) bubble(why, { keep: true }); else tip(why); }
  clearTimeout(hold); if (ctl !== my) return; S.busy = false; sendIcon();
  const buttons = doRows(kept, who); if (topic === HUDDLE || topic === MORE) { buttons.unshift(btn("Keep going", () => ask(null, MORE), ""), btn("Jump in", () => listen(), "soft")); }
  const asks = kept.filter(x => x.kind === "press"); after.push(() => { if (asks.length) { const l = $("line"); if (!l.textContent) l.textContent = "Press it if that looks right."; l.append(...asks.map(a => el("pre", "", a.ask.show))); $("bubble").classList.add("keep"); } if (buttons.length) acts(buttons); });
  if (!waiting.size && !capOn) finished();
}
const NEEDNAMES = { calendar: "calendar", jobs: "jobs", people: "people", goals: "goals", nights: "nights", log: "nights", email: "email", emails: "email", runs: "runs" };
async function fetchRow(x, needs, kept) {
  if (x.kind === "need") {
    const w = x.x.toLowerCase().split(/[^a-z]+/).filter(Boolean), d = [...new Set(w.map(k => NEEDNAMES[k]).filter(Boolean))], out = []; if (d.length) { if (Date.now() - loadedAt > 5 * 60e3) { tip("Checking your trackers", 20000); await Promise.race([loadData(), new Promise(ok => setTimeout(ok, 9000))]); } out.push(describe(S.raw, d, { days: daysText() })); }
    if (w.includes("tasks")) out.push("ALL OPEN TASKS\n" + (taskText(S.tasks, 200) || "None.")); if (w.includes("about")) out.push("ALL ABOUT " + ME.name.toUpperCase() + "\n" + S.about); if (w.includes("guide")) out.push(GUIDE.map(g => g.join(". ")).join("\n")); return out.join("\n\n") || "Nothing by that name.";
  }
  if (!mac) return `${x.kind.toUpperCase()} only works in the desktop app, not in this window.`;
  await mac.ready();
  if (x.kind === "weather") { tip("Checking the weather", 15000); return "WEATHER. " + (await mac.weather()).text; }
  if (x.kind === "news") { const t = x.x.replace(/^(top|latest|empty|news|headlines|none|general)( stories| news)?$/i, "").trim(); tip(t ? `Looking for news on ${t}` : "Getting the news", 20000); const n = await mac.news(t); for (const i of n.slice(0, 3)) if (/^https?:/.test(i.u)) kept.push({ kind: "src", t: i.t, u: i.u }); return `NEWS${t ? " on " + t : ""}, headlines only\n${n.map(i => `- ${i.t} (${i.from}${i.when ? ", " + i.when : ""})`).join("\n")}`; }
  if (x.kind === "lookup") { tip("Looking it up", 80000); const a = await mac.lookup(x.x); for (const u of a.links) if (/^https?:/.test(u)) kept.push({ kind: "src", t: new URL(u).hostname.replace(/^www\./, ""), u }); return `FROM THE WEB for "${x.x}"\n${a.text}`; }
  tip({ find: `Looking for ${x.p[1] ?? "it"}`, list: `Looking in ${x.p[1] ?? "there"}`, read: `Reading ${(x.p[1] ?? "it").split("/").pop()}`, projects: "Looking at your projects", status: `Checking ${x.p[1] ?? "the project"}` }[x.p[0].toLowerCase()] ?? "Looking", 30000); return (await mac.act(x.p)).results;
}
// Opening and making things happens at once. Anything that changes or runs something becomes a button.
async function macRow(x, who, kept) {
  if (!mac) return sayLocal(who, "I can only do that from the desktop app, not this window.");
  try { const a = /^save$/i.test(x.p[0]) ? (await mac.ready(), await mac.save(x.p[1], x.p[2], x.body)) : await mac.act(x.p); note("mac", x.p[0]); if (a.said) tip(a.said, 9000); if (a.path) kept.push({ kind: "open", path: a.path }); if (a.ask) kept.push({ kind: "press", ask: a.ask, who }); }
  catch (e) { note("mac", String(e?.message ?? e).slice(0, 90)); sayLocal(who, e?.said ?? "That didn't work on your Mac. Want to try it another way?"); }
}
async function press(a, who, b) {
  b.disabled = true; b.textContent = "Working"; try { const r = await a.go(); bubble(""); if (r.bad) return ask(null, ME.name + " pressed the button and the command had a problem. Say in one or two lines what went wrong and the next thing to try.", S.byVoice, { to: who, results: r.results }); if (r.results) { const out = r.results.split("\n").slice(3).join("\n").slice(-1500); S.lines.push(lineOf("DRAFT", "What it printed", out)); } sayLocal(who, r.said); after.push(() => { if (r.results) acts([btn("See what it printed", () => show("talk"), "soft")]); }); }
  catch (e) { bubble(""); sayLocal(who, e?.said ?? "That didn't work."); note("press", String(e?.message ?? e).slice(0, 90)); }
}
/* ---------- quick things that never reach Claude ---------- */
const pick = a => a[Math.floor(Math.random() * a.length)];
async function quick(q, voice, text) {
  const say = (w, x, open = false) => { hush(); wake(); S.byVoice = voice && open; record(lineOf("YOU", w, text)); free(); after = [() => {}]; sayLocal(w, x); }, now = new Date();
  if (q.do === "stop") { hush(); bubble(""); free(); return true; }
  if (q.do === "thanks") { say("MILO", /night/i.test(text) ? "Night. Sleep well." : pick(["Anytime.", "Yeah, of course.", "Got you.", "All good."])); return true; }
  if (q.do === "time") { say("MILO", `It's ${clock(now)}.`); return true; } if (q.do === "date") { say("MILO", now.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" }) + "."); return true; }
  if (q.do === "timer") { startTimer(Math.min(240, Math.max(1, q.min)), q.label); say("SOL", `${q.min} minutes${q.label ? " for " + q.label.replace(/^the /, "the ") : ""}. Go.`); return true; }
  if (q.do === "untimer") { stopTimer(); say("SOL", "Stopped it."); return true; }
  if (q.do === "task") { const t = addTask(q.task); tip(`Added ${t.text}${t.due ? ", " + whenText(t.due) : ""}.`, 12000, ["Undo", () => dropTask(t)]); say(AREAS[t.area] ?? "MILO", q.remind ? `Okay, I'll remind you ${whenText(t.due).replace(/^(Today|Tomorrow), /, (m, d) => d.toLowerCase() + " at ")}.` : pick(["Added.", "It's on the list.", "Got it, added."])); return true; }
  if (!mac) return false;
  try {
    await mac.ready();
    if (q.do === "weather") { const w = await mac.weather(), cold = w.feels <= -8 ? "Real jacket weather." : /rain|shower|drizzl/.test(w.sky) || w.wet >= 60 ? "Bring something for the rain or snow." : w.feels >= 24 ? "Shorts weather." : ""; say("MILO", `It's ${w.deg(w.temp)} and ${w.sky} in ${w.town}${Math.abs(w.feels - w.temp) >= 3 ? `, feels more like ${w.deg(w.feels)}` : ""}. High of ${w.deg(w.hi)} today. ${cold}`.trim()); return true; }
    if (q.do === "music") { await mac.music(q.what); hush(); free(); return true; }
    if (q.do === "open") { const a = await mac.open(q.what, q.app), dev = q.app || a.app === "Visual Studio Code"; say(dev ? "REMY" : "MILO", a.guess ? `Opened ${a.name}, that's your latest one.${a.others.length ? ` If you meant ${a.others.slice(0, 2).join(" or ")}, just say so.` : ""}` : a.others?.length ? `${a.said} There's also ${a.others[0]}.` : a.said, !!a.guess); note("mac", "open"); return true; }
  } catch (e) { note("quick", String(e?.message ?? e).slice(0, 90)); if (/not allowed/.test(e?.said ?? "")) { say("MILO", "I can't use your Mac yet. Turn it on in Settings and ask me again."); return true; } q.failed = e?.said ?? "It did not work."; }
  return false;
}
// Everything you say or type comes through here first.
async function route(text, voice) {
  const c = callsOn(text), rest = c ? c.rest : text; if (c && !c.rest) return tapCast(c.to, true); const q = quickIntent(rest);
  if (q && await quick(q, voice, text)) return; ask(text, null, voice, { to: c?.to, results: q?.failed ? `The app tried to do this by itself and could not. ${q.failed}` : "" });
}
// The rows after the spoken lines. Small things on your own list happen at once and can be undone. Everything else waits for a tap.
function doRows(rows, who) {
  const buttons = [], undo = [], said = [], find = x => { const k = x.toLowerCase().trim(); return S.tasks.find(t => !t.done && t.text.toLowerCase() === k) ?? S.tasks.find(t => !t.done && (t.text.toLowerCase().includes(k) || k.includes(t.text.toLowerCase()))); };
  const adds = rows.filter(r => r.kind === "task" && r.p[0]).slice(0, 60).map(r => ({ text: r.p[0].slice(0, 200), area: areaOf(r.p[1]), due: readWhen(r.p[2]), repeat: ["daily", "weekdays", "weekly"].includes(r.p[3]?.toLowerCase()) ? r.p[3].toLowerCase() : "" }));
  const put = () => adds.map(a => addTask(a));
  if (adds.length > 5) buttons.push(btn(`Add ${adds.length} tasks`, e => { put(); e.target.remove(); tip(`Added ${adds.length} tasks.`); show("today"); }, ""), btn("See them first", () => { S.lines.push({ w: "DRAFT", t: "Tasks to add", x: adds.map(a => `${a.text}, ${a.area}${a.due ? ", " + whenText(a.due) : ""}`).join("\n"), at: Date.now() }); show("talk"); }, "soft"));
  else if (adds.length) { const made = put(); said.push(made.length === 1 ? `Added ${made[0].text}${made[0].due ? ", " + whenText(made[0].due) : ""}.` : `Added ${made.length} tasks.`); undo.push(() => made.forEach(dropTask)); }
  for (const r of rows) {
    if (r.kind === "done" || r.kind === "drop" || r.kind === "move") { const t = find(r.p[0]); if (!t) continue; const old = { ...t }; if (r.kind === "done") finishTask(t); else if (r.kind === "drop") dropTask(t); else saveTask({ ...t, due: readWhen(r.p[1]), pinged: "" }); said.push({ done: "Done. ", drop: "Dropped ", move: "Moved " }[r.kind] + t.text + "."); undo.push(() => saveTask(old)); }
    if (r.kind === "timer") { const m = Math.max(1, Math.min(240, parseInt(r.p[0]) || 25)); startTimer(m, r.p[1]); }
    if (r.kind === "note") addNote(r.x);
    if (r.kind === "event") { const w = readWhen(r.p[0]), m = Math.max(5, Math.min(720, parseInt(r.p[1]) || 60)), title = (r.p[2] || "Block").slice(0, 120); if (w.length > 10) buttons.push(btn(`Put ${title} on my calendar`, e => addEvent(e.target, w, m, title), "")); }
    if (r.kind === "run") { const j = runs.find(j => j.name.toLowerCase() === r.x.toLowerCase().replace(/\.$/, "")); if (j) buttons.push(btn(`Start ${j.name} now`, e => startRun(j, e.target), "")); }
    if (r.kind === "work") { const j = runs.find(j => j.name === "Panel jobs" && j.on); if (j) buttons.push(btn("Hand it to Claude", e => startRun(j, e.target, "The job. " + r.x), "")); else buttons.push(btn("Copy the job", e => copy(e.target, r.x), ""), Object.assign(link("Open Claude", "https://claude.ai/new"), { className: "soft" })); record({ w: "DRAFT", t: "Job for Claude", x: r.x, at: Date.now() }); }
    if (r.kind === "draft" && r.body.trim()) { record({ w: "DRAFT", t: r.x || "Draft", x: r.body.trim(), at: Date.now() }); buttons.push(btn("Copy it", e => copy(e.target, r.body.trim()), ""), btn("Read it", () => show("talk"), "soft")); }
    if (r.kind === "log") saveLog(r, buttons);
    if (r.kind === "press") buttons.push(btn(r.ask.label, e => press(r.ask, r.who, e.target), ""));
    if (r.kind === "open") buttons.push(btn("Open it", () => mac.open(r.path).catch(() => tip("It would not open.")), ""));
    if (r.kind === "src" && buttons.length < 5) buttons.push(link(r.t.slice(0, 40), r.u, "soft"));
  }
  if (said.length) tip(said.join(" "), 12000, ["Undo", () => undo.forEach(f => f())]);
  return buttons;
}
function copy(b, text) { navigator.clipboard.writeText(text).then(() => { b.textContent = "Copied"; }, () => { b.textContent = "Couldn't copy"; show("talk"); }); }
async function startRun(job, b, text) {
  b.disabled = true; b.textContent = "Starting";
  try { mcp ??= await use("mcp"); await mcp.callTool("Claude Code Remote", "fire_trigger", { trigger_id: job.id, ...(text ? { text } : {}) }); b.textContent = "Started"; tip(`${job.name} is running. It shows up as its own chat.`); }
  catch (e) { b.textContent = "Didn't start"; note("run", e?.code); tip(e?.code === "approval_required" ? "That needs your OK. Open The Panel on claude.ai and try there." : "Couldn't confirm it started. Check claude.ai/scheduled-task before you try again."); }
}
async function addEvent(b, w, mins, title) {
  b.disabled = true; b.textContent = "Adding"; const s = new Date(w), e = new Date(+s + mins * 6e4);
  try { await mcp.callTool("Google Calendar", "create_event", { calendarId: cfg.cals.at(-1), summary: title, startTime: stamp(s) + ":00", endTime: stamp(e) + ":00", notificationLevel: "NONE" }); b.textContent = "On your calendar"; loadedAt = 0; loadData(true); }
  catch (x) { b.textContent = "Didn't add"; note("event", x?.code); tip("Couldn't confirm it was added. Check your calendar before you try again."); }
}

/* ---------- your data ---------- */
const local = d => stamp(d) + ":00", say = d => whenText(stamp(d));
let loading;
function loadData(fresh) { return loading ??= load(fresh).finally(() => loading = null); }
async function load(fresh) {
  mcp ??= await use("mcp"); await Promise.race([ready, new Promise(r => setTimeout(r, 8000))]); if (!mcp) return;
  const d = { failed: [] }, opt = { cache: { staleTime: 120000, gcTime: 3600000, ...(fresh ? { refresh: true } : {}) } }, call = (s, t, i) => mcp.callTool(s, t, i, opt).then(grab);
  const bad = (k, label, e) => { if (S.raw[k]) d[k] = S.raw[k]; d.failed.push(label); if (e?.code) note(k, e.code); };
  const sheets = Object.entries(cfg.sheets).map(async ([k, { proj, node, sheet, range }]) => {
    try { const v = await call("Claude Docs", "read", { ref: { object: "node", id: node }, container: { kind: "project", id: proj }, engine: "workbook", payload: { kind: "readCells", sheet, range } }); const r = toRecords(v?.value ?? v); if (r) d[k] = r; else throw 0; }
    catch (e) { bad(k, { jobs: "job tracker", people: "people tracker", goals: "goals", log: "night log" }[k], e); }
  });
  const cal = (async () => { try {
    const a = new Date(), b = new Date(+a + 7 * 864e5), got = await Promise.all(cfg.cals.map(calendarId => call("Google Calendar", "list_events", { calendarId, startTime: local(a), endTime: local(b), pageSize: 50, orderBy: "startTime" }))); if (got.some(g => !g)) throw 0;
    d.events = got.flatMap(g => g.events ?? []).filter(e => e.status !== "cancelled").map(e => { const s = e.start ?? {}, all = !s.dateTime, st = new Date(all ? `${s.date}T00:00` : s.dateTime); return { title: String(e.summary ?? "Busy").slice(0, 120), start: all ? null : st, at: +st, when: all ? whenText(dayKey(st)) + ", all day" : say(st) }; }).sort((x, y) => x.at - y.at);
  } catch (e) { bad("events", "calendar", e); } })();
  const mail = (async () => { try {
    const v = await call("Gmail", "search_threads", { query: "in:inbox is:unread newer_than:3d -category:promotions -category:social", pageSize: 12, view: "THREAD_VIEW_SUMMARY" }); if (!v) throw 0;
    d.mail = (v.threads ?? []).map(t => { const m = t.messages?.at(-1) ?? {}; return { from: String(m.addressDisplayNames?.find(a => a.emailAddress === m.sender)?.displayName ?? m.sender ?? "Someone").slice(0, 60), subject: String(m.subject ?? "").slice(0, 120), snippet: String(m.snippet ?? "").replace(/&\w+;|&#\d+;/g, " ").slice(0, 160), url: /^https:\/\/mail\.google\.com\//.test(t.viewUrl) ? t.viewUrl : null }; });
  } catch (e) { bad("mail", "email", e); } })();
  const trig = (async () => { try {
    const v = await call("Claude Code Remote", "list_triggers", { limit: 30 }); if (!Array.isArray(v?.data)) throw 0;
    runs = v.data.map(r => ({ id: r.id, name: String(r.name), on: !!r.enabled, next: r.next_run_at ? say(new Date(r.next_run_at)) : "", last: r.last_fired_at ? say(new Date(r.last_fired_at)) : "" })); d.runs = runs;
  } catch (e) { bad("runs", "scheduled runs", e); } })();
  await Promise.all([...sheets, cal, mail, trig]); S.raw = d; loadedAt = Date.now(); raise(); status();
  if (d.failed.length === sheets.length + 3) tip("I couldn't read your trackers, calendar or email. Allow them in this app's Permissions menu.");
  if (S.tab === "today" || S.tab === "runs") pane();
}
function raise() {
  const seen = store.get("seen", []); S.hands = S.handsOn && S.awake ? findHands(S.raw, S.tasks).filter(h => !seen.includes(h.key)) : [];
  for (const id of ids) { const h = S.hands.find(h => h.w === id), b = art[id].b; b.querySelector(".hand")?.remove(); if (h) b.append(el("span", "hand", h.label)); b.title = h ? `${CAST[id].name}. ${h.label}` : `${CAST[id].name}. ${CAST[id].role}`; }
  desktop?.app?.dock.setBadge(S.hands.length ? String(S.hands.length) : "").catch(() => {});
}
// What the empty text box says. The next thing on your day, so the bar is useful when nobody is talking.
function status() {
  if (S.live) return; let s = S.to ? `Ask ${CAST[S.to].name}` : "Talk or type";
  if (S.widget && S.awake && !S.to) { const now = new Date(), e = (S.raw.events ?? []).find(e => e.start && e.start > now && e.start - now < 12 * 36e5), t = S.tasks.filter(t => !t.done && t.due && t.due.slice(0, 10) <= dayKey()).sort(byDue); if (e) s = `${clock(e.start)} ${e.title}`; else if (t.length) s = t.length === 1 ? t[0].text : `${t.length} things today`; }
  $("txt").placeholder = s;
}

/* ---------- saved things ---------- */
const chatDoc = () => "chats/" + dayKey(); let saving = Promise.resolve();
const queue = f => QUIET ? Promise.resolve() : saving = saving.then(f).catch(e => note("save", e?.code ?? String(e?.message ?? e).slice(0, 80)));
async function openDb() {
  db = await use("db"); if (!db) { S.tasks = store.get("tasks", []); return pane(); }
  await db.doc("panel/config").get().then(s => { if (s.exists) cfg = { ...cfg, ...s.data() }; }).catch(() => {});
  db.doc("panel/context").get().then(s => { if (s.exists) { S.about = s.data().text ?? ""; if (S.tab === "know") pane(); } }).catch(() => {});
  db.collection("notes").onSnapshot(s => { S.notes = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.at - b.at).slice(-80); if (S.tab === "know" && document.activeElement?.id !== "about") pane(); }, () => {});
  db.collection("tasks").onSnapshot(s => { S.tasks = s.docs.map(d => ({ id: d.id, ...d.data() })); raise(); status(); if (S.tab === "today") pane(); }, () => {});
  db.collection("days").onSnapshot(s => { S.days = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); }, () => {});
  const y = new Date(); y.setDate(y.getDate() - 1);
  const old = await Promise.all(["chats/" + dayKey(y), chatDoc()].map(p => db.doc(p).get().then(s => s.exists ? s.data().lines ?? [] : []).catch(() => []))); S.lines = [...old.flat(), ...S.lines]; if (S.tab === "talk") pane();
}
function saveLine({ w, t, x, at, s }) { if (!db || QUIET) return; const path = chatDoc(); queue(async () => { const d = await db.doc(path).get(); if (d.metadata?.fromCache && !d.exists) return; await db.doc(path).set({ lines: [...(d.exists ? d.data().lines ?? [] : []), { w, t, x: x.slice(0, 4000), at, ...(s ? { s } : {}) }].slice(-200) }); }); }
function addNote(text) { text = text.slice(0, 240); if (!text || S.notes.some(n => n.text === text)) return; const n = { id: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, at: Date.now() }; S.notes.push(n); if (db) queue(() => db.doc("notes/" + n.id).set({ text, at: n.at })); }
function saveTask(t) { const i = S.tasks.findIndex(x => x.id === t.id); if (i < 0) S.tasks.push(t); else S.tasks[i] = t; const { id, ...rest } = t; if (db) queue(() => db.doc("tasks/" + id).set(rest)); else store.set("tasks", S.tasks); raise(); status(); if (S.tab === "today") pane(); return t; }
function addTask(a) { return saveTask({ id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), text: a.text, area: a.area, due: a.due || "", repeat: a.repeat || "", done: 0, at: Date.now(), pinged: "" }); }
function dropTask(t) { S.tasks = S.tasks.filter(x => x.id !== t.id); if (db) queue(() => db.doc("tasks/" + t.id).delete()); else store.set("tasks", S.tasks); raise(); status(); if (S.tab === "today") pane(); }
function finishTask(t) { bump("done", 1); if (t.repeat) saveTask({ ...t, due: nextWhen(t.due, t.repeat), pinged: "", at: Date.now() }); else saveTask({ ...t, done: Date.now() }); }
function bump(k, n, day = dayKey()) { const d = { ...(S.days[day] ?? {}) }; d[k] = typeof n === "number" ? (d[k] ?? 0) + n : n; S.days[day] = d; if (db) queue(() => db.doc("days/" + day).set(d)); }
function daysText() { const k = Object.keys(S.days).sort().slice(-7); return k.length ? "LAST DAYS IN THE PANEL\n" + k.map(d => { const x = S.days[d]; return `- ${d}, ${x.focus ?? 0} focus minutes, ${x.done ?? 0} tasks done${x.log ? `, check-in. ${x.log}` : ""}`; }).join("\n") : ""; }
function saveLog(r, buttons) {
  const day = dayKey(new Date(Date.now() - 4 * 36e5)), names = ["Done", "Slipped and why", "Energy", "Must-dos tomorrow"], text = r.p.slice(0, 4).map((v, i) => v && `${names[i]}. ${v}`).filter(Boolean).join(" "); bump("log", text.slice(0, 900), day); tip("Saved your check-in.");
  const j = runs.find(j => ME.nightRun && j.name === ME.nightRun && j.on); if (j) buttons.push(btn("Send it to tomorrow's plan", e => startRun(j, e.target, `${ME.name} already did the night check-in inside The Panel for ${day}, so skip those questions. Log this row now, then show tomorrow's plan and wait for a yes. ${text} Open tasks for the plan. ${taskText(S.tasks).split("\n").slice(0, 15).join(" ")}`), ""));
}
// A short record of what works in which window, so a problem can be found later.
const health = { at: 0 }; function note(k, v) { health[k] = v ?? "ok"; clearTimeout(note.t); note.t = setTimeout(() => { if (db) db.doc("panel/" + (inApp ? "health-app" : "health-web")).set({ ...health, at: Date.now(), view: S.view }).catch(() => {}); }, 4000); }

/* ---------- time, focus, reminders ---------- */
function startTimer(m, label = "") { S.timer = { end: Date.now() + m * 6e4, m, label: (label || "Focus").slice(0, 60) }; store.set("timer", S.timer); tick(); tray2(); if (S.tab === "today") pane(); }
function stopTimer(ran) { const t = S.timer; if (!t) return; S.timer = null; store.set("timer", null); const min = Math.round(t.m - Math.max(0, t.end - Date.now()) / 6e4); if (min >= 5) bump("focus", min); if (!ran) tip(min >= 5 ? `Stopped. ${min} minutes counted.` : "Stopped."); tick(); tray2(); if (S.tab === "today") pane(); }
const left = () => { const s = Math.max(0, Math.ceil((S.timer.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
function tick() { const c = $("clock"); c.hidden = !S.timer; if (!S.timer) return; if (Date.now() >= S.timer.end) { const t = S.timer; stopTimer(true); return ping(`${t.m} minutes done. ${t.label === "Focus" ? "Take five." : t.label + "."}`, "SOL", [btn("Take 5", () => { startTimer(5, "Break"); bubble(""); }, ""), btn("Go again", () => { startTimer(t.m, t.label); bubble(""); }, "soft")]); } c.textContent = left(); const b = document.querySelector(".focus b"); if (b) b.firstChild.textContent = left(); }
function chime() { try { const a = chime.a ??= new AudioContext(); a.resume(); [[660, 0], [880, .14]].forEach(([f, t]) => { const o = a.createOscillator(), g = a.createGain(), s = a.currentTime + t; o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.12, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + .7); o.connect(g).connect(a.destination); o.start(s); o.stop(s + .75); }); } catch { /* no sound yet */ } }
function ping(text, w, buttons = []) {
  chime(); if (inApp) desktop.permissions.state("notifications").then(s => { if (s === "granted") desktop.notification.show({ body: text }); }).catch(() => {});
  const wait = () => talking() || S.live; if (wait()) { tip(text, 20000); const go = () => wait() ? setTimeout(go, 3000) : ping.show(text, w, buttons); setTimeout(go, 3000); } else ping.show(text, w, buttons);
}
ping.show = (text, w, buttons) => {
  bubble(text, { w, buttons, keep: true }); fold(60000);
  if (S.pings && S.voice && S.awake) { if (tts) tts.speak(text, { voice: vo(w), language: "en", rate: S.rate }).then(() => tts?.cost && note("voiceCost", +tts.cost().toFixed(2))).catch(() => {}); }
};
function remind() {
  const now = new Date(), n = stamp(now);
  for (const t of S.tasks) if (!t.done && t.due?.length > 10 && t.due <= n && t.pinged !== t.due) { const late = now - new Date(t.due) > 6 * 36e5; saveTask({ ...t, pinged: t.due }); if (!late) return ping(t.text, AREAS[t.area] ?? "SOL", [btn("Done", () => { finishTask(S.tasks.find(x => x.id === t.id) ?? t); bubble(""); }, ""), btn("In 15 minutes", () => { saveTask({ ...t, due: stamp(new Date(Date.now() + 9e5)), pinged: "" }); bubble(""); }, "soft")]); }
}
setInterval(tick, 1000); setInterval(() => { remind(); status(); raise(); }, 20000);
setInterval(() => { if (S.awake && !document.hidden && !talking()) loadData(); }, 10 * 60e3);

/* ---------- files ---------- */
const script = src => new Promise((ok, no) => { const s = el("script"); s.src = src; s.onload = ok; s.onerror = () => no(Error("load")); document.head.append(s); });
async function readFile(f) {
  const n = f.name || "Pasted picture"; if (/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) return { name: n, blob: f };
  if (f.size > 25e6) throw Error("big");
  if (/\.pdf$/i.test(n)) { const P = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/"; if (!window.pdfjsLib) { await script(P + "pdf.min.js"); await script(P + "pdf.worker.min.js"); } const d = await pdfjsLib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise; let t = ""; for (let i = 1; i <= Math.min(d.numPages, 80) && t.length < 9e4; i++) { let y; for (const it of (await (await d.getPage(i)).getTextContent()).items) { if (y != null && Math.abs(it.transform[5] - y) > 4) t += "\n"; t += it.str + " "; y = it.transform[5]; } t += "\n"; } if (t.trim().length < 40) throw Error("scan"); return { name: n, text: t.slice(0, 9e4) }; }
  if (/\.docx$/i.test(n)) { if (!window.mammoth) await script("https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js"); return { name: n, text: (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value.slice(0, 9e4) }; }
  const t = await f.text(); if (/\u0000/.test(t.slice(0, 2000))) throw Error("kind"); return { name: n, text: t.slice(0, 9e4) };
}
async function addFiles(list) {
  for (const f of [...list].slice(0, 5)) { try { tip("Reading " + (f.name || "the picture")); S.files.push(await readFile(f)); tip(""); } catch (e) { tip({ scan: "That PDF is a scan with no text. Add screenshots of the pages instead.", big: "That file is too big. Keep it under 25 MB." }[e.message] ?? "I can't read that kind of file. PDF, Word, text, code and pictures work."); } }
  tray(); $("txt").focus(); if (S.files.length) $("txt").placeholder = "What should they do with it?";
}
function tray() { $("tray").replaceChildren(...S.files.map(f => { const b = btn(f.name + "  ×", () => { S.files = S.files.filter(x => x !== f); tray(); }, ""); b.setAttribute("aria-label", "Remove " + f.name); return b; })); if (!S.files.length) status(); sendIcon(); }
$("clip").onclick = () => $("file").click(); $("file").onchange = e => { addFiles(e.target.files); e.target.value = ""; };
addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
addEventListener("paste", e => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); addFiles(f); } });

/* ---------- listening ---------- */
let quiet;
const earOn = {
  words(text, final) { if (!final) { if (S.widget) { $("line").textContent = text || "Go ahead"; $("line").scrollTop = 1e4; } else $("txt").value = text; return; } $("txt").value = ""; S.level = 0; const f = S.follow; S.follow = false; const asked = /\?\s*$/.test(S.lines.filter(l => l.w !== "YOU" && l.w !== "DRAFT").at(-1)?.x ?? "");
    if (text && worthIt(text, { followUp: f, asked })) route(text, true); else { status(); bubble(""); fold(1500); if (text) { used(u => u.noise++); if (!f) tip("I heard something, but not a question. Try again.", 5000); } } },
  state(on) { S.live = on; $("mic").classList.toggle("live", on || S.armed); $("mic").setAttribute("aria-label", on ? "Send what I said" : "Talk"); if (on) { bubble("Go ahead", { keep: true }); if (!store.get("heard")) store.set("heard", 1); } fit(); },
  level(v) { S.level += (v - S.level) * .5; $("mic").style.setProperty("--lv", S.level.toFixed(2)); }
};
function listen(wait) {
  if (S.live) return; if (!ear) return arm();
  const p = ear.start(wait); if (talking()) { if (ear.kind === "local") hush(); else { ctl?.abort(); capQ = []; capOn = false; clearTimeout(capTimer); waiting.clear(); after = []; S.busy = false; setActive(null); } } wake();
  if (ear.kind === "local" && !listen.once) { listen.once = 1; tip("Getting the mic ready", 20000); p?.then(() => tip("")).catch(() => {}); }
  p?.catch(e => {
    const c = e?.code ?? e?.name; note("mic", c ?? String(e?.message).slice(0, 80));
    if (c === "stopped" || c === "dismissed") return; if (c === "NotFoundError") return tip("I can't find a mic. Check your Mac's sound settings.");
    if (c === "not_granted" || c === "NotAllowedError") return tip("The mic isn't allowed yet. If you just said yes, press it again. If not, turn it on in Permissions.", 14000);
    if (c === "no_gesture" || c === "rate_limited") return tip("Press the mic again.");
    ear = null; arm();
  });
}
// The backup. The Mac or Quick write types what you say, and this sends it when you pause.
function arm() { wake(); S.armed = !S.armed; $("mic").classList.toggle("live", S.armed); $("txt").focus(); if (S.armed) { if (talking()) hush(); tip("Hold your Quick write key, or press your Mac's dictation key, and talk. It sends when you pause.", 14000); } else tip(""); }
async function wireEar() {
  const d = await use("dictation"); if (d) { ear = claudeEar(d, earOn); return note("ear", "claude"); }
  if (navigator.mediaDevices?.getUserMedia && window.Worker && inApp && !S.clear) { ear = localEar(earOn); note("ear", "local"); if (store.get("heard")) setTimeout(() => ear?.warm?.(), 4000); } else note("ear", "none");
}
$("mic").onclick = () => { S.follow = false; S.live ? ear.finish() : listen(); };
$("txt").oninput = () => { sendIcon(); clearTimeout(quiet); if (S.armed && $("txt").value.trim()) quiet = setTimeout(submit, 2200); };
function submit() {
  clearTimeout(quiet); const v = $("txt").value.trim(); if (!v && !S.files.length) return; $("txt").value = ""; sendIcon(); const voice = S.armed; if (S.armed) { S.armed = false; $("mic").classList.remove("live"); tip(""); }
  if (/^\+/.test(v)) { const q = quickTask(v); if (q.text) { const t = addTask(q); tip(`Added ${t.text}${t.due ? ", " + whenText(t.due) : ""}.`, 9000, ["Undo", () => dropTask(t)]); } return; }
  if (S.files.length) ask(v, null, voice); else route(v, voice);
}
$("say").onsubmit = e => { e.preventDefault(); if (talking() && !$("txt").value.trim()) hush(); else submit(); };
addEventListener("keydown", e => {
  if (e.key === "Escape") { if (S.live) { e.preventDefault(); ear.cancel(); bubble(""); return; } if (S.open) { e.preventDefault(); drawer(false); } return; }
  if (e.code === "Space" && !e.repeat && !/INPUT|TEXTAREA|BUTTON|A/.test(e.target.tagName)) { e.preventDefault(); $("mic").click(); }
});

/* ---------- waking up, picking someone ---------- */
function wake() { if (S.awake) return false; S.awake = true; loadData(); return true; }
function tapCast(id, keep) {
  const first = wake(), h = S.hands.find(h => h.w === id);
  if (h) { store.set("seen", [...store.get("seen", []), h.key].slice(-60)); raise(); return ask(null, h.topic, true); }
  const same = S.to === id && !first && !keep; S.to = same ? null : id; for (const k of ids) art[k].b.setAttribute("aria-pressed", String(k === S.to)); status(); chips();
  if (same) { hush(); return bubble(""); }
  if (S.live) ear?.cancel();
  hush(); S.byVoice = true; after = [() => {}]; const l = { w: id, t: "YOU", x: HI[id][Math.floor(Math.random() * HI[id].length)], at: Date.now() }; speakLine(l); if (S.widget) $("txt").focus();
}
const HI = { MILO: ["Hey. What do you need?", "Yo. Talk to me.", "I'm here. What's up?", "Hey, hey. What are we doing?"], SOL: ["Hey. What's going on?", "Morning, night, whenever. What do you need?", "I'm here. Talk to me."], DEX: ["Yeah? Give me the headline.", "Go. I'm listening.", "What are we chasing today?"], JUNO: ["Hey you. What are we figuring out?", "Okay, I'm curious. Go.", "Talk to me."], REMY: ["Alright. What's the idea?", "Let me guess, a new project.", "Go on. Convince me."] };
// A few lines with no Claude behind them, to check that the sound works.
function soundCheck() { if (S.live) ear?.cancel(); hush(); wake(); for (const [w, t, x] of [["MILO", "YOU", "Hey, I'm Milo. Just talk to me, and I'll pull in whoever you need."], ["SOL", "YOU", "I'm Sol. I've got your days, and your one free hour. Nobody touches that."], ["DEX", "SOL", "Dex. I do the career side, so, I mean... I might need a morning or two."], ["JUNO", "DEX", "Wait, no. School comes first, Dex. I'm Juno, by the way."], ["REMY", "ALL", "Right. And I'm Remy. I look after the code, and I ask what all this costs."]]) speakLine({ w, t, x, at: Date.now() }); after = [() => note("soundCheck", "played")]; }
function chips() {
  const H = new Date().getHours(), A = {
    all: [H < 12 && H > 4 ? ["Brief me", null, MORNING] : H >= 20 || H < 4 ? ["Wrap up my day", null, NIGHT] : ["What's next?", "What should I do right now, and why that?"], ["News", "What's in the news today? Give me the few that matter to me."], ["Let them talk", null, HUDDLE], ["Focus 25", () => startTimer(25)], ["What am I avoiding?", "Be honest. What am I avoiding right now?"], ["Check my email", "Anything in my unread email that needs me?"], ["What can you do?", () => show("guide")]],
    MILO: [["News", "What's in the news today? Give me the few that matter to me."], ["Weather", () => route("What's the weather?", S.voice)], ["Ask me something", "Ask me one good question about my week."], ["Find a file", "I need a file on my Mac. Ask me which one."], ["Small wins", "Give me three things I can finish in ten minutes each."]],
    SOL: [["Plan my day", "Plan my day with me. What should today look like?"], ["Focus 50", () => startTimer(50)], ["What should I drop?", "Look at everything on my plate. What should I drop or move?"], ["Plan my weekend", "Help me plan this weekend. Something fun and one useful thing."]],
    DEX: [["Look at my resume", "Find my resume on my Mac, read it, and tell me the three things to fix first."], ["Mock interview", "Run a mock interview with me. Ask which company or role first, then one question at a time."], ["What's due?", "Which job and people follow-ups are due, and which one first?"], ["Draft a follow-up", "Draft the most important follow-up I owe someone."], ["Practice my pitch", "Let me practise telling you about myself, then give me honest feedback."]],
    JUNO: [["Quiz me", "Quiz me on something I'm studying. Ask me what first if you don't know."], ["Explain something", "I want to understand something. Ask me what, then explain it simply."], ["What's due?", "What school work is due soon, and what should I start?"], ["How do I sound?", "I'll paste or say something I wrote. Tell me honestly how it comes across."]],
    REMY: [["Open my latest project", () => route("Open my latest project in VS Code", S.voice)], ["New Python project", "Set up a new Python project for me. Ask me the name first."], ["Where was I?", "Check my latest code project. Where was I, and what is the next small step?"], ["Poke holes", "Pick one of my projects or ideas and poke holes in it. Then tell me what to do about it."], ["Test an idea", "I have an idea. Ask me what it is, then help me find the cheapest test."], ["Teach me money", "Teach me one investing or money idea in two minutes. Then ask me one question about it."]] };
  $("chips").replaceChildren(...A[S.to ?? "all"].map(([l, a, topic]) => btn(l, typeof a === "function" ? a : () => ask(a, topic))));
}

/* ---------- the side: today, talk, notes, runs, settings ---------- */
const TABS = { today: "Today", talk: "Talk", know: "Notes", runs: "Runs", guide: "Guide", set: "Settings" };
function drawer(open, tab = S.tab) { S.open = open; S.tab = tab; $("menu").setAttribute("aria-expanded", String(open)); body.classList.toggle("open", open); side(); pane(); fit(); }
const wide = () => S.view === "full" && innerWidth >= 1060;
function side() { $("drawer").hidden = !(S.open || wide()); }
function show(tab) { S.tab = tab; if (wide()) pane(); else drawer(true, tab); }
$("menu").onclick = () => drawer(!S.open); addEventListener("resize", side);
$("clock").onclick = () => show("today");
$("add").onsubmit = e => { e.preventDefault(); const q = quickTask($("new").value); if (q.text) addTask(q); $("new").value = ""; };
function pane() {
  $("tabs").replaceChildren(...Object.entries(TABS).map(([k, v]) => { const b = btn(v, () => { S.tab = k; pane(); }, ""); b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(k === S.tab)); return b; }));
  $("add").hidden = S.tab !== "today"; ({ today: paneToday, talk: paneTalk, know: paneKnow, runs: paneRuns, guide: paneGuide, set: paneSet })[S.tab]();
}
function taskRow(t) {
  const r = el("div", "tk" + (t.done ? " ok" : "")), x = btn("", () => t.done ? saveTask({ ...t, done: 0 }) : finishTask(t), ""), tx = btn("", () => { S.openTask = S.openTask === t.id ? null : t.id; pane(); }, "tx"), late = t.due && !t.done && whenDate(t.due) < new Date();
  r.style.setProperty("--k", CAST[AREAS[t.area] ?? "SOL"].color); x.setAttribute("aria-label", (t.done ? "Not done, " : "Done, ") + t.text); tx.append(t.text, el("small", late ? "late" : "", [t.due && whenText(t.due), t.area, t.repeat && { daily: "every day", weekdays: "weekdays", weekly: "every week" }[t.repeat]].filter(Boolean).join(" · "))); r.append(x, tx);
  if (S.openTask === t.id) { const m = el("div", "mv"), to = (l, n) => btn(l, () => { const d = new Date(); d.setDate(d.getDate() + n); S.openTask = null; saveTask({ ...t, due: dayKey(d) + (t.due?.length > 10 ? t.due.slice(10) : ""), pinged: "" }); }, ""); m.append(to("Today", 0), to("Tomorrow", 1), to("Next week", 7), btn("Focus on it", () => { startTimer(25, t.text); S.openTask = null; pane(); }, ""), btn("Delete", () => { S.openTask = null; dropTask(t); tip(`Deleted ${t.text}.`, 9000, ["Undo", () => saveTask(t)]); }, "")); r.append(m); }
  return r;
}
function paneToday() {
  const p = $("pane"), top = p.scrollTop, out = [], today = dayKey(), open = S.tasks.filter(t => !t.done).sort(byDue), sec = (h, list) => { if (list.length) out.push(el("h2", "", h), ...list); };
  const f = el("div", "focus"); if (S.timer) { const b = el("b", "", left()); b.append(el("small", "", S.timer.label)); f.append(b, btn("Stop", () => stopTimer())); } else f.append(...[25, 50, 90].map(m => btn(`Focus ${m}`, () => startTimer(m)))); out.push(f);
  const ev = (S.raw.events ?? []).filter(e => dayKey(new Date(e.at)) <= dayKey(new Date(Date.now() + 864e5))).slice(0, 5); sec("Coming up", ev.map(e => { const r = el("div", "row"), s = el("span", "", e.title); s.append(el("small", "", e.when)); r.append(s); return r; }));
  sec("Late", open.filter(t => t.due && t.due.slice(0, 10) < today).map(taskRow)); sec("Today", open.filter(t => t.due.slice(0, 10) === today).map(taskRow));
  const lim = dayKey(new Date(Date.now() + 7 * 864e5)); sec("This week", open.filter(t => t.due.slice(0, 10) > today && t.due.slice(0, 10) <= lim).map(taskRow)); sec("Later", open.filter(t => t.due.slice(0, 10) > lim).map(taskRow)); sec("Any time", open.filter(t => !t.due).map(taskRow));
  const due = r => r["Next date"] && r["Next date"] <= today, car = [...(S.raw.jobs ?? []).filter(j => due(j) && !/Rejected|Skipped/.test(j.Status)).map(j => [j.Company, j["Next step"]]), ...(S.raw.people ?? []).filter(x => due(x) && x.Stage !== "Closed").map(x => [x.Name, x["Next step"]])];
  sec("Career follow-ups", car.slice(0, 6).map(([a, b]) => { const r = el("div", "row"), s = el("span", "", a); s.append(el("small", "", b || "Next step due")); r.append(s, btn("Ask Dex", () => { S.to = "DEX"; ask(`Help me with ${a}. ${b || ""}`); S.to = null; })); return r; }));
  sec("Unread email", (S.raw.mail ?? []).slice(0, 5).map(m => { const r = el("div", "row"), s = el("span"), t = m.url ? link(m.subject || "No subject", m.url) : el("span", "", m.subject); s.append(t, el("small", "", m.from)); r.append(s); return r; }));
  sec("Done today", S.tasks.filter(t => t.done && dayKey(new Date(t.done)) === today).map(taskRow));
  if (!open.length && !ev.length) out.push(el("p", "", S.awake ? "Nothing here yet. Add a task above, or just tell them." : "Say hi to Milo to load your day."));
  const d = S.days[today]; if (d?.focus) out.push(el("p", "", `${d.focus} focus minutes today.`)); p.replaceChildren(...out); p.scrollTop = top;
}
function paneTalk() {
  const p = $("pane"); p.replaceChildren(...S.lines.slice(-140).map(l => {
    if (l.w === "DRAFT") { const d = el("div", "dr"), h = el("b", "", l.t); h.append(btn("Copy", e => copy(e.target, l.x))); d.append(h, l.x); return d; }
    const d = el("div", "ln" + (l.w === "YOU" ? " me" : "")); d.style.setProperty("--k", CAST[l.w]?.color ?? "#fff"); d.append(el("b", "", l.w === "YOU" ? "You" : CAST[l.t] ? `${CAST[l.w]?.name} to ${CAST[l.t].name}` : CAST[l.w]?.name), l.x);
    if (l.s) { const s = el("div", "src"); for (const { u, t } of l.s) if (/^https?:\/\//.test(u)) s.append(link(t.slice(0, 60), u)); d.append(s); } return d; }));
  if (!S.lines.length) p.append(el("p", "", "What you all say shows up here, with drafts you can copy.")); p.scrollTop = p.scrollHeight;
}
function paneKnow() {
  const p = $("pane"), a = el("textarea"); a.id = "about"; a.value = S.draftAbout ?? S.about; a.setAttribute("aria-label", "About you"); a.oninput = () => S.draftAbout = a.value;
  const b = btn("Save", async () => { b.textContent = "Saving"; try { await db.doc("panel/context").set({ text: a.value }); S.about = a.value; S.draftAbout = undefined; b.textContent = "Saved"; } catch { b.textContent = "Didn't save, try again"; } });
  p.replaceChildren(el("h2", "", "About you"), el("p", "", "They read this every time. Change anything."), a, b, el("h2", "", "Things you told them")); if (!S.notes.length) p.append(el("p", "", "Nothing yet. They write down what still matters in a month."));
  for (const n of [...S.notes].reverse()) { const r = el("div", "row"), x = btn("Forget", () => { S.notes = S.notes.filter(k => k !== n); if (db) queue(() => db.doc("notes/" + n.id).delete()); paneKnow(); }); x.setAttribute("aria-label", "Forget " + n.text); r.append(el("span", "", n.text), x); p.append(r); }
}
function paneRuns() {
  const p = $("pane"); p.replaceChildren(el("h2", "", "Your scheduled runs"), el("p", "", runs.length ? "Start one early, or let it run on time." : S.awake ? "I can't see them from here yet." : "Say hi to Milo first."));
  for (const r of runs) { const d = el("div", "row"), t = el("span", "", r.name); t.append(el("small", "", [!r.on ? "Off" : r.next || "Only when you start it", RUNINFO[r.name]].filter(Boolean).join(". "))); d.append(t); if (r.on && r.name !== "Panel jobs") d.append(btn("Run now", e => startRun(r, e.target))); p.append(d); }
}
function paneGuide() {
  const p = $("pane"), out = []; for (const [h, t] of GUIDE) { const d = el("div", "guide"); d.append(el("b", "", h), el("p", "", t)); out.push(d); }
  const tr = (h, list) => { const d = el("div", "try"); d.append(...list.map(x => btn(x, () => { if (!wide()) drawer(false); route(x, S.voice); }))); out.push(el("h2", "", h), d); };
  tr("Try with Milo", ["What's in the news?", "What's the weather?", "Remind me to stretch at 9 pm", "Set a 25 minute focus timer"]); if (inApp) tr("Try on your Mac", ["Find my resume and tell me what to fix", "Open my latest Python project in VS Code", "Open my Downloads folder", "Remy, where did I leave off in my code?"]); tr("Try with the team", ["Dex, who should I message first?", "Juno, quiz me on something", "What am I avoiding?", "How do my automations work?"]);
  p.replaceChildren(...out);
}
function paneSet() {
  const p = $("pane"), row = (label, sub, c) => { const r = el("div", "row"), s = el("span", "", label); if (sub) s.append(el("small", "", sub)); r.append(s, c); return r; };
  const sw = (label, on, fn) => { const b = btn("", () => { const v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", String(v)); fn(v); }, "sw"); b.setAttribute("role", "switch"); b.setAttribute("aria-label", label); b.setAttribute("aria-checked", String(on)); return b; };
  const flag = (label, sub, key, k) => row(label, sub, sw(label, S[k], v => { S[k] = v; store.set(key, v); if (k === "voice" && !v) hush(); if (k === "handsOn") raise(); }));
  const rate = el("input"); rate.type = "range"; rate.min = .8; rate.max = 1.4; rate.step = .05; rate.value = S.rate; rate.setAttribute("aria-label", "Speed"); rate.oninput = () => { S.rate = +rate.value; store.set("rate", S.rate); tts?.setRate?.(S.rate); };
  const seg = (now, opts, fn) => { const s = el("div", "seg"); for (const [k, l] of opts) { const b = btn(l, () => fn(k), ""); b.setAttribute("aria-pressed", String(k === now)); s.append(b); } return s; };
  const V = { claude: "Claude's voices", loading: "Loading. Your Mac's voice covers for now", light: "Simple built-in voices", real: "The real voices", mac: "Your Mac's voices", setup: "Setting up the real voices" };
  p.replaceChildren(el("h2", "", "Voice"), flag("Speak out loud", S.wantMac ? V.mac : V[S.source] ?? "", "voice", "voice"), row("Hear everyone", "They say hi to each other", btn("Play", soundCheck)));
  if (inApp && !["real", "setup", "claude"].includes(S.source)) p.append(row("Real voices", "Much more natural. One free download, about 450 MB, and they stay on your Mac", btn("Set up", setupReal)));
  if (builtIn && window.speechSynthesis) p.append(row("Which voices", "The team's own, or the ones from your Mac", btn(S.wantMac ? "Mac" : "Their own", () => { S.wantMac = !S.wantMac; store.set("wantMac", S.wantMac); hush(); useBuilt(); pane(); })));
  p.append(row("Speed", "", rate)); if (ear?.canReopen) p.append(flag("Keep the mic going", "After they answer, listen for your reply", "talkBack", "talkBack"));
  p.append(el("h2", "", "Reminders"), flag("Raise a hand", "When something is due or about to start", "hands", "handsOn"), flag("Say reminders out loud", "", "pings", "pings"));
  if (inApp) {
    const am = el("small", "", "Checking"); mac.state().then(st => am.replaceWith(st === "granted" ? el("small", "", "On") : btn(st === "denied" ? "Turn it on" : "Allow it", () => (st === "denied" ? desktop.permissions.manage() : mac.ready()).then(pane, () => tip("It's still off. You can change it in Permissions.")))));
    p.append(el("h2", "", "Your Mac"), row("Let the team use my Mac", "Find and open files, apps and projects. Changing or running anything waits for your press", am));
    p.append(el("h2", "", "Desktop"), S.widget ? row("Size", "", seg(S.view, [["bar", "Bar"], ["card", "Card"]], setView)) : row("Float on my desktop", "", btn("Float it", () => float())));
    if (S.widget) p.append(row("See-through background", "The mic turns off with this on", sw("See-through background", S.clear, v => float(v))), row("Normal window", "", btn("Open it big", unfloat)));
    p.append(row("Hide", "Option Shift T brings them back", btn("Hide", () => desktop.window.hide().catch(() => {}))), row("Permissions", "", btn("Open", () => desktop.permissions.manage().catch(() => {}))), el("p", "", "Option Shift T opens the mic from anywhere."));
  } else p.append(el("p", "", "The desktop bar has size options. Open this page in the Claude desktop app to install it."));
  const u = used(), k = n => n >= 1000 ? `${Math.round(n / 1000)}k` : n; p.append(el("h2", "", "Claude use today"), el("p", "", u.asks || u.free ? `${u.asks} ${u.asks === 1 ? "question" : "questions"} went to Claude, about ${k(u.tok)} tokens. ${u.free} ${u.free === 1 ? "thing was" : "things were"} done on your Mac for free${u.noise ? `, and ${u.noise} random ${u.noise === 1 ? "sound was" : "sounds were"} ignored` : ""}.` : "Nothing yet. Claude is only used when you ask something."));
  p.append(el("p", "", "Start a line with + to add a task without asking anyone. Try + gym tomorrow at 6 #personal"));
}

/* ---------- on the desktop ---------- */
const WIDTH = { bar: 520, card: 400 }, look = clear => ({ frame: false, alwaysOnTop: true, dragHeight: 0, resizable: true, maximizable: false, fullscreenable: false, minWidth: 320, minHeight: 56, width: 520, height: 64, ...(clear ? { transparent: true, hasShadow: false } : { hasShadow: true, roundedCorners: true, backgroundColor: "#0d0b14" }) });
let fitTimer, lastFit = "";
function fit() { if (!S.widget) return; clearTimeout(fitTimer); fitTimer = setTimeout(async () => {
  const h = Math.ceil($("app").getBoundingClientRect().height), key = S.view + h; if (key === lastFit || h < 40) return; lastFit = key;
  await desktop.window.place({ pin: S.pin, width: WIDTH[S.view], height: h }).catch(() => { lastFit = ""; });
}, 50); }
// Grow away from the nearest edge of the screen, so the bar itself never moves.
function corner() { const up = screenY + outerHeight / 2 > (screen.availTop ?? 0) + screen.availHeight / 2, right = screenX + outerWidth / 2 > (screen.availLeft ?? 0) + screen.availWidth / 2; S.pin = (up ? "bottom" : "top") + (right ? "_right" : "_left"); body.classList.toggle("up", up); body.classList.toggle("down", !up); }
function setView(v) { S.view = v; body.dataset.view = v; if (S.widget) store.set("size", v); for (const id of ids) art[id].cv.width = art[id].cv.height = v === "full" ? 440 : v === "card" ? 190 : 132; side(); status(); if (S.tab === "set") pane(); lastFit = ""; fit(); }
async function float(clear = S.clear) {
  try { const st = await desktop.permissions.request(["full-access", "overlay", "shortcuts", "menu-bar", "notifications"]); if (st.overlay !== "granted") return tip("Floating needs your OK. You can allow it in Settings, under Permissions."); store.set("float", true); store.set("clear", clear); const r = await desktop.window.setOptions(look(clear)); if (r.applied === "next_open") tip("Quit the app and open it again, and they'll float."); }
  catch (e) { note("float", String(e?.message ?? e).slice(0, 100)); tip("Couldn't float the window. Quit the app, open it again and try once more."); }
}
function unfloat() { store.set("float", false); desktop.window.setOptions({ width: 1180, height: 780 }).catch(() => tip("Quit the app and open it again to switch.")); }
async function drawIcon(template) {
  const c = document.createElement("canvas"), n = template ? 64 : 256, g = c.getContext("2d"); c.width = c.height = n;
  if (template) for (const [i, h] of [18, 36, 54, 28, 42].entries()) { g.beginPath(); g.roundRect(4 + i * 12, 32 - h / 2, 8, h, 4); g.fill(); }
  else { const img = new Image(); img.src = "icon.png"; await img.decode(); g.drawImage(img, 0, 0, n, n); } return c.toDataURL("image/png");
}
const showUp = () => { desktop.window.show().catch(() => {}); $("txt").focus(); };
async function tray2() {
  if (!inApp || await desktop.permissions.state("menu-bar").catch(() => 0) !== "granted") return;
  const item = (label, click) => ({ label, click }), go = f => () => { showUp(); f(); };
  desktop.tray.set({ icon: tray2.icon ??= await drawIcon(true), title: S.timer ? `${Math.ceil((S.timer.end - Date.now()) / 6e4)}m` : "", toolTip: "Talk to Milo", menu: [item("Talk", go(() => listen())), item("Brief me", go(() => ask(null, MORNING))), item("Let them talk", go(() => ask(null, HUDDLE))), S.timer ? item("Stop the timer", () => stopTimer()) : item("Focus for 25 minutes", () => startTimer(25)), { type: "separator" }, item("Show", showUp), item("Hide", () => desktop.window.hide().catch(() => {}))] }).catch(() => {});
}
setInterval(() => { if (S.timer) tray2(); }, 60000);
async function wireDesktop() {
  desktop = await use("desktop"); if (!desktop) return;
  if (!desktop.fs) {
    const st = await desktop.install?.state().catch(() => "unavailable"), b = $("desk"); if (st !== "available" && st !== "installed") return;
    const open = st === "installed" && desktop.install.open; if (st === "installed" && !open) return;
    b.hidden = false; b.textContent = open ? "Open the desktop one" : "Put them on my desktop";
    b.onclick = () => desktop.install[open ? "open" : "request"]().then(r => { if (r === "installed") { b.hidden = true; tip("Installing. Open The Panel from your apps, then press Float it on my desktop.", 20000); } if (r === "failed") tip("That didn't install. Try again."); }, () => tip("That didn't work. Try again.")); return;
  }
  inApp = true; mac = macTools(desktop, { readFile, note }); real = realVoices(mac, desktop, note); drawIcon().then(i => desktop.app.dock.setIcon(i)).catch(() => {});
  const ok = await desktop.permissions.state("overlay").catch(() => "unavailable"), { applied } = await desktop.window.getOptions().catch(() => ({ applied: {} })), on = ok === "granted" && applied?.frame === false; note("overlay", ok + (on ? " on" : ""));
  S.clear = !!applied?.transparent && on; const want = store.get("float", true), wantClear = store.get("clear", false);
  if (on && want && S.clear === wantClear) {
    S.widget = true; body.classList.add("w"); body.classList.toggle("clear", S.clear); $("size").onclick = () => { if (!S.open) corner(); setView(S.view === "bar" ? "card" : "bar"); };
    const grab = btn("", null, "ic"); grab.id = "more"; grab.setAttribute("aria-label", "Open today, notes and settings"); grab.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h9"/></svg>'; grab.onclick = () => { if (!S.open) corner(); drawer(!S.open); }; $("say").insertBefore(grab, $("size"));
    $("bubble").classList.remove("keep"); corner(); if (S.pin === "top_left" && !store.get("placed2")) S.pin = "bottom_right";
    if (!store.get("placed2")) await desktop.window.place({ anchor: "bottom_right", margin: 20, width: 520, height: 64 }).then(() => { store.set("placed2", true); body.classList.add("up"); body.classList.remove("down"); }).catch(() => {});
    setView(store.get("size", "bar")); new ResizeObserver(() => fit()).observe($("app")); setInterval(() => { if (!S.open && !talking() && !$("bubble").classList.contains("keep")) corner(); }, 3000);
    desktop.window.setVisibleOnAllWorkspaces(true).catch(() => {});
    if (await desktop.permissions.state("shortcuts").catch(() => 0) === "granted") desktop.globalShortcut.register("Alt+Shift+T", () => { showUp(); if (!S.live) listen(); }).catch(() => {});
    tray2(); wake();
  } else if (ok === "granted" && want) desktop.window.setOptions(look(wantClear)).catch(() => {});
  else if (want) { const b = $("desk"); b.hidden = false; b.textContent = "Turn them on"; b.onclick = () => float(wantClear); bubble("Hey, new version. Press this, say yes to what your Mac asks, and we're all back on your desktop.", { w: "MILO", keep: true, buttons: [btn("Turn them on", () => float(wantClear), "")] }); }
  else { const b = $("desk"); b.hidden = false; b.textContent = "Float it on my desktop"; b.onclick = () => float(wantClear); }
}

/* ---------- start ---------- */
async function wireTts() {
  tts = await use("tts"); note("voice", tts ? "claude" : "none"); S.source = tts ? "claude" : "mac";
  if (tts) hookTts(); else if (window.Worker && window.AudioContext) pickVoices().catch(e => note("voiceTrouble", String(e?.message ?? e)));
  if (S.tab === "set") pane();
}
// Claude's voices aren't offered in the desktop window. The Mac's own voice covers the first seconds. Then the real voices if they are set up, or the light ones.
const openVoice = kind => new Promise((ok, no) => { const v = localVoice({ kind, ...(kind === "real" ? { make: real.worker } : {}), onReady: n => { if (n === 1 && !v.tried) { v.tried = true; v.trial().then(t => ok([v, t]), no); } }, onTrouble: w => { note(kind + "Trouble", w); no(Error(w)); } }); v.boot(); setTimeout(() => no(Error("slow to load")), 90000); });
async function pickVoices(demo) {
  window.speechSynthesis?.getVoices(); if (S.source !== "setup") S.source = "loading"; let best = null, kind = "mac";
  let broke = false; if (inApp && (demo || await real.has())) { const [v, t] = await openVoice("real").catch(() => { broke = true; return [null, [9, 9]]; }); note("real", t.join(" ")); if (demo && v) await real.mark(true); if (v && t[1] < .8) { best = v; kind = "real"; } else v?.quit(); }
  if (!best) { const [v, t] = await openVoice("light").catch(() => [null, [9, 9]]); note("light", t.join(" ")); if (v && t[1] < .85) { best = v; kind = "light"; } else v?.quit(); }
  const was = builtIn; builtIn = best; S.source = kind; note("voice", kind); useBuilt(); if (was && was !== best) setTimeout(() => was.quit(), 4000); if (S.tab === "set") pane();
  if (demo) setTimeout(soundCheck, 900); if (demo) return broke; if (kind !== "real" && S.widget && !store.get("realLater") && await mac.state() === "granted") setTimeout(() => { if (talking() || S.live) return; bubble("Want us to sound real? It's one free download, about 450 MB, and it stays on your Mac.", { w: "MILO", keep: true, buttons: [btn("Set it up", setupReal, ""), btn("Later", () => { store.set("realLater", true); bubble(""); }, "soft")] }); }, 2500);
}
async function setupReal() {
  if (S.source === "setup") return; const was = S.source; S.source = "setup"; bubble(""); if (S.tab === "set") pane();
  try { await real.setup(t => tip(t, 60000)); tip("Trying them out", 20000); const broke = await pickVoices(true); tip(S.source === "real" ? "The real voices are on." : broke ? "They installed but didn't start. Press Set up to try once more." : "They're installed, but this Mac is too busy for them right now. The simple voices are on.", 12000); note("setup", "done"); }
  catch (e) { S.source = was; note("setup", String(e?.message ?? e).slice(0, 160)); tip(e?.said ?? "That didn't finish. Press Set up again.", 20000); if (S.tab === "set") pane(); }
}
let builtIn = null;
function useBuilt() { const go = () => { if (S.active || capOn || waiting.size > held.length) return setTimeout(go, 800); tts = S.wantMac ? null : builtIn; if (tts && !tts.hooked) { tts.hooked = true; hookTts(); } }; go(); }
function hookTts() {
  tts.setRate?.(S.rate); tts.onLine(({ id }) => { const l = waiting.get(id); if (l) setActive(l); });
  tts.onState(({ state, reason }) => { if (state !== "idle") return; if (reason === "viewer_stopped") { ctl?.abort(); capQ = []; waiting.clear(); after = []; S.busy = false; } if (!capOn) { setActive(null); setTimeout(finished, 30); } });
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ txt: $("txt").value, about: S.draftAbout, tab: S.tab, add: $("new").value }));
const boot = d => { if (d?.txt) $("txt").value = d.txt; if (d?.add) $("new").value = d.add; if (d?.about) S.draftAbout = d.about; if (d?.tab) { S.tab = d.tab; pane(); } };
setView("full"); chips(); pane(); tick(); sendIcon(); hot?.ready ? hot.ready(boot) : boot(hot?.data ?? {});
ready = openDb(); wireDesktop().then(() => Promise.all([wireTts(), wireEar()])).then(() => { if (S.tab === "set") pane(); }); use("sample").then(s => sample = s);
if (location.hash === "#check") { script("check.js").then(() => selfCheck(note)).then(() => note("check", "done"), e => note("check", String(e))); use("mcp").then(m => note("connectors", m ? "ok" : "none")); }
}
