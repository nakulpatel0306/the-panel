{
const $ = id => document.getElementById(id);
const ORDER = ["sol", "dex", "milo", "juno", "remy"];
const TALK = [
  ["milo", "you", "Okay, so the essay and the interview are both on Thursday. Juno, Dex, who wants it?", "t1", 5.2],
  ["dex", "milo", "Me. Interview first. You can’t get an extension on an interview.", "t2", 3.3],
  ["juno", "dex", "Okay, but the essay’s half done. Give me tomorrow morning and it’s off the list.", "t3", 4.5],
  ["sol", "you", "So, essay tomorrow at nine, interview prep after lunch. And tomorrow night’s still yours.", "t4", 5.3],
  ["remy", "you", "Fine by me. The side project’s survived worse.", "t5", 2.8]
];
const TEAM = {
  milo: { role: "Your everyday buddy, and the one in charge", bio: "Easygoing, quick and a bit dry. He handles small talk, news, weather and quick answers, and works out who should take the rest.", asks: ["What’s in the news today?", "What am I avoiding right now?", "Give me three things I can finish in ten minutes each"] },
  sol: { role: "Your days and your life", bio: "Calm and warm, and thinks in time and energy. Sol plans the day around what you can do, and protects your free hour.", asks: ["Plan my day with me", "What should I drop or move?", "Wrap up my day"] },
  dex: { role: "Your career", bio: "Fast and competitive. Dex thinks in odds and next moves, and hates it when you apply without a person attached.", asks: ["Read my resume and tell me what to fix first", "Run a mock interview with me", "Draft the follow-up I owe someone"] },
  juno: { role: "School, and how you come across", bio: "Curious and sharp. Juno explains from the basics, quizzes you one question at a time, and says so when something sounds fake.", asks: ["Quiz me on what I’m studying", "Explain this simply", "How does this message sound?"] },
  remy: { role: "Code, projects and money", bio: "A sceptical engineer. Remy knows where your projects are, thinks in trade-offs, and asks who would use it and what to cut.", asks: ["Where was I in my last project?", "Open my latest project in VS Code", "Poke holes in this idea"] }
};

/* ---------- the stage ---------- */
const audio = new Audio(), spots = {};
let run = 0, sound = false;
for (const id of ORDER) {
  const b = document.createElement("button"), c = document.createElement("canvas"), n = document.createElement("span");
  b.type = "button"; b.setAttribute("aria-label", `Hear ${CAST[id].name}`); n.textContent = CAST[id].name; b.append(c, n); $("cast").append(b);
  spots[id] = { b, c, a: actor(c, id) }; b.onclick = () => solo(id);
}
function bubble(id, text) {
  const s = spots[id].c.getBoundingClientRect(), o = $("bubble").getBoundingClientRect();
  $("bubble").style.setProperty("--c", CAST[id].color); $("bubble").style.setProperty("--x", Math.max(44, Math.min(o.width - 44, s.left + s.width / 2 - o.left)) + "px");
  $("who").textContent = CAST[id].name; $("line").textContent = text;
}
function face_(id, to) { for (const k of ORDER) { const s = spots[k]; s.a.talking = k === id; s.b.classList.toggle("on", k === id); s.a.lookAt = !id ? null : k === id ? spots[to]?.c ?? null : spots[id].c; } }
const wait = ms => new Promise(r => setTimeout(r, ms));
// Resolves when the line has been said, or after its length when there's no sound.
async function say(file, secs) {
  if (!sound) return wait(secs * 1000);
  audio.src = `media/${file}.m4a`;
  const ended = new Promise(r => { audio.onended = r; audio.onerror = r; audio.onpause = r; });
  try { await audio.play(); } catch { return wait(secs * 1000); }
  return ended;
}
function stop() { run++; audio.onpause = audio.onended = null; audio.pause(); face_(null); portrait.talking = false; $("play").textContent = "Hear them talk"; }
async function talk(loud) {
  stop(); const me = run; sound = loud; if (loud) $("play").textContent = "Stop";
  for (const [id, to, text, file, secs] of TALK) { bubble(id, text); face_(id, to); await say(file, secs); if (me !== run) return; await wait(220); if (me !== run) return; }
  stop();
}
const HELLO = { milo: "Hey, I’m Milo. Just talk to me, and I’ll pull in whoever you need.", sol: "I’m Sol. I’ve got your days, and your one free hour. Nobody touches that.", dex: "I’m Dex. Tell me the job you want, and I’ll tell you the odds.", juno: "I’m Juno. Quiz you, explain it, or tell you when something sounds fake. Your pick.", remy: "I’m Remy. I look after the code, and I ask what all this costs." };
async function solo(id) { stop(); const me = run; sound = true; bubble(id, HELLO[id]); face_(id, "you"); await say(id, 4); if (me === run) stop(); }
$("play").onclick = () => $("play").textContent === "Stop" ? stop() : talk(true);

/* ---------- the team ---------- */
const portrait = actor($("portrait"), "milo");
for (const id of ["milo", "sol", "dex", "juno", "remy"]) {
  const b = document.createElement("button"); b.type = "button"; b.id = "tab-" + id; b.textContent = CAST[id].name; b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "panel"); b.onclick = () => meet(id); $("names").append(b);
}
$("names").onkeydown = e => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return; const all = [...$("names").children], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]; next.focus(); next.click(); };
function meet(id) {
  stop(); $("team").dataset.who = portrait.id = id; $("panel").setAttribute("aria-labelledby", "tab-" + id);
  for (const b of $("names").children) { const on = b.id === "tab-" + id; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; }
  $("role").textContent = TEAM[id].role; $("bio").textContent = TEAM[id].bio; $("hear").textContent = `Hear ${CAST[id].name}`;
  $("asks").replaceChildren(...TEAM[id].asks.map(t => { const l = document.createElement("li"); l.textContent = t; return l; }));
  sprite(id).decode().then(() => paint(portrait, performance.now()), () => {});
}
$("hear").onclick = async () => { stop(); const me = run; sound = true; portrait.talking = true; await say(portrait.id, 4); if (me === run) stop(); };
meet("milo");

// They start on their own once, silently, so the page opens mid-conversation. Not for people who asked for less motion.
bubble(TALK[0][0], TALK[0][2]);
if (!calm) setTimeout(() => { if (run === 1) talk(false); }, 900);
addEventListener("resize", () => { const id = ORDER.find(k => spots[k].a.talking) ?? ORDER.find(k => CAST[k].name === $("who").textContent); if (id) bubble(id, $("line").textContent); });
}
