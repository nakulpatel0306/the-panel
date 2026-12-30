// What the team can do on your Mac. Only the things in this file, nothing else. Everything needs "full access", which you give once per version.
// Looking and opening happen at once. Making something new never overwrites. Moving, renaming, trashing and commands come back as { ask }, and the app shows a button first.
function macTools(desktop, { readFile, note }) {
  const { fs, childProcess: cp, shell } = desktop; let home = "", projCache = null, appCache = null;
  const J = (...p) => p.join("/").replace(/\/+/g, "/"), base = p => p.split("/").pop(), dir = p => p.slice(0, p.lastIndexOf("/")) || "/", ext = p => (base(p).match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
  const fail = m => { throw Object.assign(Error(m), { said: m }); };
  // Runs one program with its parts kept apart, so a name can never turn into a command.
  const run = (cmd, args = [], { cwd, ms = 20000, max = 4e6 } = {}) => new Promise((ok, no) => {
    let out = "", err = "", over = false; const p = cp.spawn(cmd, args, cwd ? { cwd } : {}), t = setTimeout(() => { over = true; p.kill("SIGKILL").catch(() => {}); ok({ out, err, code: null, late: true }); }, ms);
    p.stdout.on("data", d => { if (out.length < max) out += d; }); p.stderr.on("data", d => { if (err.length < 2e5) err += d; });
    p.on("error", e => { clearTimeout(t); no(e); }); p.on("close", code => { clearTimeout(t); if (!over) ok({ out, err, code }); }); p.stdin.end().catch(() => {});
  });
  const sh = (script, args = [], o) => run("/bin/zsh", ["-lc", script, "zsh", ...args], o);
  async function ready(ask = true) {
    let st = await desktop.permissions.state("full-access").catch(() => "unavailable"); if (st === "prompt" && ask) st = (await desktop.permissions.request(["full-access"]).catch(() => ({})))["full-access"] ?? "prompt";
    if (st !== "granted") fail(st === "denied" ? "Using your Mac was not allowed. It can be turned on in Settings, under Permissions." : "Using your Mac is not allowed yet. It can be turned on in Settings.");
    if (!home) home = (await desktop.os.homedir()).replace(/\/$/, ""); return true;
  }

  /* ---------- what is off limits ---------- */
  const SECRET = /^\.|\.(pem|key|p12|pfx|keychain|keychain-db|kdbx|ovpn|ppk|jks|keystore|gpg|1pux)$|\.env(\.|$)|id_(rsa|dsa|ecdsa|ed25519)|password|passwd|secret(?!ar)|credential|recovery.?(codes?|key)|seed.?phrase|private.?key|api.?key|service.?account|(access|auth|api|bearer|refresh|bot|github|slack).?token|^tokens?\.(txt|json|ya?ml)$/i;
  // Keys also turn up inside ordinary files, so they are cut from any text before the team sees it.
  const KEYS = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)|\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bsk-[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{20,}|\bxox[abprs]-[\w-]{10,}|\bAIza[\w-]{30,}/g;
  const redact = t => t.replace(KEYS, "[key removed]");
  // Things that run when they are opened. Some of them look like folders.
  const PROGRAM = /\.(app|appex|command|tool|terminal|workflow|action|service|pkg|mpkg|dmg|prefpane|saver|plugin|bundle|kext|scptd?|applescript|jar|jnlp|webloc|inetloc|fileloc|url|code-workspace)$/i;
  const harmless = p => p.split("/").some(x => PROGRAM.test(x)) ? fail("That is a program, so it was not opened.") : p;
  async function safe(p, { write = false } = {}) {
    let real = await fs.realpath(p).catch(() => null); if (!real) { if (!write) fail(`${base(p)} is not there.`); real = J(await fs.realpath(dir(p)).catch(() => fail("That folder is not there.")), base(p)); }
    const H = await fs.realpath(home).catch(() => home); if (real !== H && !real.startsWith(H + "/")) fail("That's outside your home folder, so it's off limits.");
    const parts = real.slice(H.length + 1).split("/").filter(Boolean); if (parts[0] === "Library" && !/^Library\/Mobile Documents\/com~apple~CloudDocs/.test(parts.join("/")) || parts.some(x => SECRET.test(x))) fail("That's a private or system file, so it's off limits.");
    return real;
  }
  const SKIP = /^(node_modules|\.|Library$|__pycache__|venv$|env$|dist$|build$|Pods$|DerivedData|target$|Applications$|Photos Library)|\.(app|photoslibrary|xcodeproj|framework|bundle)$/;
  const show = p => p === home ? "home folder" : p.startsWith(home + "/") ? p.slice(home.length + 1).split("/").join(" / ") : p;

  /* ---------- finding things from loose words ---------- */
  const STOP = new Set("my the a an in on of to at from folder folders directory dir file files called named that this please desktop documents document downloads download inside into it and or project projects repo environment env app new latest recent last".split(" "));
  const words = s => String(s ?? "").toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  const keys = s => words(s).filter(w => !STOP.has(w));
  const squash = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; } else { if (++e > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } } } return e + (a.length - i) + (b.length - j) <= 1; };
  function score(name, ks) { // 0 to 1, how much of what you said is in the name
    if (!ks.length) return 0; const sq = squash(name), ws = words(name.replace(/([a-z])([A-Z])/g, "$1 $2")); let hit = 0;
    for (const k of ks) if (ws.includes(k)) hit += 1; else if (sq.includes(k) && k.length > 2) hit += .85; else if (ws.some(w => near(w, k) || (k.endsWith("s") && w === k.slice(0, -1)) || (w.length > 3 && w.startsWith(k)))) hit += .7;
    return hit / ks.length * (sq === ks.join("") ? 1.2 : 1);
  }
  const list = p => fs.readdir(p).then(l => l.filter(e => !e.name.startsWith(".")), () => []);
  async function walk(root, { depth = 5, max = 9000, dirsOnly = false } = {}) {
    const out = [], q = [[root, 0]]; let seen = 0;
    while (q.length && seen < max) { const [p, d] = q.shift(); for (const e of await list(p)) { seen++; const full = J(p, e.name), isDir = e.isDirectory && !/\.(app|photoslibrary|bundle|framework|rtfd|pages|key|numbers)$/i.test(e.name); if (!dirsOnly || isDir) out.push({ path: full, name: e.name, isDir, d }); if (isDir && d < depth && !SKIP.test(e.name)) q.push([full, d + 1]); } }
    return out;
  }
  const PLACES = [[/\bdesktop\b/i, "Desktop"], [/\b(documents?)\b/i, "Documents"], [/\bdownloads?\b/i, "Downloads"], [/\bpictures\b/i, "Pictures"], [/\bmovies\b/i, "Movies"], [/\bicloud\b/i, "Library/Mobile Documents/com~apple~CloudDocs"], [/\bhome( folder)?\b/i, ""]];
  const place = s => PLACES.find(([r]) => r.test(s ?? ""));
  // Folder words can carry a place, like career folder on desktop.
  async function folder(said) {
    const s = String(said ?? "").trim(); if (!s) return null; if (/^[~/]/.test(s)) { const p = s.replace(/^~/, home); return (await fs.stat(p).catch(() => null))?.isDirectory ? harmless(await safe(p)) : null; }
    const pl = place(s), root = pl ? J(home, pl[1]) : null, ks = keys(s); if (root && !ks.length) return root;
    const roots = root ? [root] : ["Desktop", "Documents", "Downloads", "Projects", "Developer", "Sites", ...ME.folders].map(x => J(home, x)); let all = [];
    for (const r of roots) all.push(...await walk(r, { depth: root ? 4 : 2, dirsOnly: true, max: 5000 })); if (!root) all.push(...(await list(home)).filter(e => e.isDirectory && e.name !== "Library").map(e => ({ path: J(home, e.name), name: e.name, isDir: true, d: 0 })));
    const best = all.map(f => ({ ...f, s: score(f.name, ks) - f.d * .04 })).filter(f => f.s >= .55).sort((a, b) => b.s - a.s); return best[0] ? harmless(await safe(best[0].path)) : null;
  }
  const KIND = { pdf: ["pdf"], word: ["docx", "doc", "pages"], doc: ["docx", "doc", "pages"], docx: ["docx"], picture: ["png", "jpg", "jpeg", "heic", "webp"], image: ["png", "jpg", "jpeg", "heic", "webp"], photo: ["jpg", "jpeg", "heic", "png"], screenshot: ["png"], spreadsheet: ["xlsx", "csv", "numbers"], excel: ["xlsx", "xls"], csv: ["csv"], slides: ["pptx", "key"], powerpoint: ["pptx"], notebook: ["ipynb"], video: ["mp4", "mov"], zip: ["zip"] };
  async function find(what, where) {
    const root = where ? await folder(where) : null; if (where && !root) fail(`No folder like "${where}" was found.`);
    let ks = keys(what), kinds = []; ks = ks.filter(k => { const x = KIND[k] ?? KIND[k.replace(/s$/, "")]; if (x) kinds.push(...x); return !x; }); const latest = /\b(latest|newest|recent|last)\b/i.test(what);
    let all = root ? await walk(root, { depth: 6 }) : (await Promise.all(["Desktop", "Documents", "Downloads", "Projects", "Developer", ...ME.folders].map(x => walk(J(home, x), { depth: 4, max: 4000 })))).flat();
    if (!root && ks.length) { const r = await run("/usr/bin/mdfind", ["-onlyin", home, "-name", ks.join(" ")], { ms: 6000 }).catch(() => null); const have = new Set(all.map(f => f.path)); for (const p of (r?.out ?? "").split("\n").slice(0, 200)) if (p.startsWith(home + "/") && !have.has(p) && !/\/(Library|node_modules|\.[^/]+)\//.test(p)) all.push({ path: p, name: base(p), isDir: false, d: 3 }); }
    all = all.filter(f => !SECRET.test(f.name) && (!kinds.length || kinds.includes(ext(f.path)))).map(f => ({ ...f, s: ks.length ? score(f.name.replace(/\.[a-z0-9]+$/i, ""), ks) : .6 })).filter(f => f.s >= .5).sort((a, b) => b.s - a.s || a.d - b.d).slice(0, 40);
    for (const f of all) f.at = (await fs.stat(f.path).catch(() => null))?.mtimeMs ?? 0;
    return all.sort((a, b) => latest || !ks.length ? b.at - a.at : b.s - a.s || b.at - a.at).slice(0, 8);
  }
  // One file from words, or from a path the team saw in results.
  async function one(said, wantDir) {
    const s = String(said ?? "").trim().replace(/^["']|["']$/g, ""); if (/^[~/]/.test(s)) return safe(s.replace(/^~/, home));
    if (s.includes(" / ")) { const p = J(home, s.split(" / ").join("/")); if (await fs.exists(p)) return safe(p); }
    if (wantDir) return await folder(s) ?? fail(`No folder like "${s}" was found.`);
    const m = s.match(/^(.+?) (?:in|from|on|inside) (?:my |the )?(.+)$/i); let got = m ? await find(m[1], m[2]).catch(() => []) : []; if (!got.length) got = await find(s);
    if (!got.length) fail(`Nothing like "${s}" was found.`); if (got[1] && got[1].s >= got[0].s - .01 && got[0].name !== got[1].name && got[0].s < 1.1) got.unsure = true; const p = await safe(got[0].path); return Object.assign(new String(p), { others: got.unsure ? got.slice(1, 4) : [] });
  }

  /* ---------- projects ---------- */
  const MARK = { python: ["pyproject.toml", "requirements.txt", "setup.py", "Pipfile", "manage.py", ".venv", "venv"], node: ["package.json"], other: [".git", "Cargo.toml", "go.mod", "pom.xml", "Package.swift", "Makefile"] };
  const marks = names => { const has = n => names.some(e => e.name === n); return { python: MARK.python.some(has) || names.some(e => e.name.endsWith(".py")), node: MARK.node.some(has), other: MARK.other.some(has) }; };
  async function projects(kind) {
    if (!projCache || Date.now() - projCache.at > 6e5) {
      const out = [], roots = ["Projects", ...ME.folders, "Sites", "Desktop", "Documents", "Developer", "code", "repos", "github", ""].map(x => J(home, x)), seen = new Set();
      const look = async (p, d) => { if (seen.has(p) || out.length > 160) return; seen.add(p); const names = (await fs.readdir(p).catch(() => [])).map(e => e), has = n => names.some(e => e.name === n), { python: py, node: nd, other } = marks(names);
        if (p !== home && (py || nd || other)) { out.push({ path: p, name: base(p), python: py, node: nd, venv: has(".venv") ? ".venv" : has("venv") ? "venv" : "", at: (await fs.stat(p).catch(() => null))?.mtimeMs ?? 0 }); if (!has("packages") && !has("apps")) return; }
        if (d > 0) for (const e of names) if (e.isDirectory && !SKIP.test(e.name) && !["Music", "Movies", "Pictures", "Public"].includes(e.name)) await look(J(p, e.name), d - 1); };
      for (const r of roots) if (await fs.exists(r).catch(() => false)) await look(r, r === home ? 1 : 2); projCache = { at: Date.now(), list: out.sort((a, b) => b.at - a.at) };
    }
    return projCache.list.filter(p => !kind || p[kind]);
  }
  async function project(said) {
    if (/^[~/]/.test(said) || said.includes(" / ")) { const p = await one(said, true); return (await projects()).find(x => x.path === String(p)) ?? { path: String(p), name: base(String(p)) }; }
    const kind = /\bpython|\bpy\b/i.test(said) ? "python" : /\b(node|javascript|react|next ?js|typescript)\b/i.test(said) ? "node" : null, ks = keys(said).filter(k => !/^(python|py|node|javascript|react|nextjs|typescript|any|one|some|environment|code|vs)$/.test(k)), all = await projects(ks.length ? null : kind);
    if (!ks.length) return all.length ? Object.assign({}, all[0], { others: all.slice(1, 6), guess: true }) : fail(`No ${kind ?? ""} project was found.`.replace("  ", " "));
    const best = all.map(p => ({ ...p, s: score(p.name, ks) })).filter(p => p.s >= .5).sort((a, b) => b.s - a.s || b.at - a.at); if (best[0]) return best[1]?.s === best[0].s ? { ...best[0], others: best.slice(1, 4) } : best[0];
    const f = await folder(said); return f ? { path: f, name: base(f) } : fail(`No project like "${said}" was found.`);
  }

  /* ---------- apps and sites ---------- */
  const ALIAS = { "vs code": "Visual Studio Code", vscode: "Visual Studio Code", "v s code": "Visual Studio Code", "visual studio code": "Visual Studio Code", chrome: "Google Chrome", settings: "System Settings", "system preferences": "System Settings", word: "Microsoft Word", excel: "Microsoft Excel", powerpoint: "Microsoft PowerPoint", teams: "Microsoft Teams", outlook: "Microsoft Outlook", zoom: "zoom.us", iterm: "iTerm", "face time": "FaceTime", calculator: "Calculator", imessage: "Messages", texts: "Messages" };
  const SITE = { github: "https://github.com", gmail: "https://mail.google.com", email: "https://mail.google.com", "google calendar": "https://calendar.google.com", youtube: "https://www.youtube.com", linkedin: "https://www.linkedin.com", claude: "https://claude.ai", chatgpt: "https://chatgpt.com", leetcode: "https://leetcode.com", "google drive": "https://drive.google.com", "google docs": "https://docs.google.com", instagram: "https://www.instagram.com", reddit: "https://www.reddit.com", "hacker news": "https://news.ycombinator.com", "stack overflow": "https://stackoverflow.com", google: "https://www.google.com", figma: "https://www.figma.com", vercel: "https://vercel.com", netflix: "https://www.netflix.com", twitter: "https://x.com", ...ME.sites };
  async function apps() { if (appCache) return appCache; const all = []; for (const r of ["/Applications", "/System/Applications", "/System/Applications/Utilities", "/Applications/Utilities", J(home, "Applications")]) for (const e of await fs.readdir(r).catch(() => [])) if (e.name.endsWith(".app")) all.push({ name: e.name.slice(0, -4), path: J(r, e.name) }); return appCache = all; }
  async function app(said) { const s = words(said).filter(w => !/^(my|the|app|application|up|a)$/.test(w)).join(" "), all = await apps(), want = ALIAS[s] ?? s, q = squash(want); return q ? all.find(a => squash(a.name) === q) ?? (q.length > 3 ? all.find(a => squash(a.name).startsWith(q)) ?? all.find(a => near(squash(a.name), q)) : null) : null; }
  const openIn = async (a, p) => { const r = await run("/usr/bin/open", p ? ["-a", a.path, p] : ["-a", a.path]); if (r.code) fail(`${a.name} would not open.`); };
  // Handing a file to a terminal or an installer can run it, so files only go to apps that show or edit them.
  const VIEWERS = /^(Visual Studio Code|Cursor|Zed|Windsurf|Xcode|Sublime Text|Nova|PyCharm|IntelliJ IDEA|WebStorm|Android Studio|TextEdit|Preview|Finder|Microsoft (Word|Excel|PowerPoint)|Pages|Numbers|Keynote|LibreOffice|Adobe Acrobat|Google Chrome|Safari|Firefox|Arc|Obsidian|Typora|Figma|Photos|QuickTime Player|VLC)\b/i;
  const TERMINALS = /^(Terminal|iTerm|Ghostty|Warp|kitty|Alacritty|WezTerm)\b/i;
  async function fits(a, p) { harmless(p); const isDir = (await fs.stat(p)).isDirectory; if (!VIEWERS.test(a.name) && !(isDir && TERMINALS.test(a.name))) fail(`${a.name} could run that, so open it yourself.`);
    // An editor can be told to run a task as soon as a folder opens, and not all of them ask first.
    const tasks = J(p, ".vscode/tasks.json"), t = isDir && await fs.exists(tasks) ? String(await fs.readFile(tasks, "utf8")).replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))) : "";
    if (/folderOpen/i.test(t) && !TERMINALS.test(a.name)) fail(`${base(p)} runs something as soon as it opens, so open it yourself.`); }
  // sure is true when it was a clear match, so the app can skip asking Claude.
  async function open(what, inApp) {
    what = String(what ?? "").trim();
    if (inApp) { const a = await app(inApp) ?? fail(`${inApp} is not installed.`); const pj = await project(what).catch(() => null) ?? { path: await folder(what) ?? String(await one(what)) }; const p = await safe(pj.path); await fits(a, p); await openIn(a, p); if (pj.path) projCache && (projCache.at = 0); return { said: `Opened ${pj.name ?? base(p)} in ${a.name}.`, name: pj.name ?? base(p), app: a.name, guess: !!pj.guess, others: (pj.others ?? []).map(o => o.name), venv: pj.python ? pj.venv || "none" : undefined }; }
    const k = words(what).filter(w => !/^(my|the|a|up|site|website|page|dot|com)$/.test(w)).join(" "), a = /folder|project|file/i.test(what) ? null : await app(what); if (a) { await openIn(a); return { said: `Opened ${a.name}.`, name: a.name, app: a.name }; }
    if (SITE[k]) { await run("/usr/bin/open", [SITE[k]]); return { said: `Opened ${k}.`, name: k }; }
    const f = /\.[a-z0-9]{2,5}$|pdf|resume|file|doc\b/i.test(what) && !/folder/i.test(what) ? null : await folder(what); if (f) { await run("/usr/bin/open", ["-a", "Finder", f]); return { said: `Opened the ${base(f)} folder.`, name: base(f) }; }
    const p = await one(what); harmless(String(p)); await shell.openPath(String(p)).catch(e => fail(/EPERM/.test(e.message) ? "That is a program, so it was not opened." : `${base(String(p))} would not open.`)); return { said: `Opened ${base(String(p))}.`, name: base(String(p)), others: (p.others ?? []).map(o => o.name) };
  }

  /* ---------- reading ---------- */
  const TEXT = /^(txt|md|markdown|csv|tsv|json|ya?ml|toml|ini|cfg|html?|css|js|mjs|jsx|ts|tsx|py|ipynb|java|c|h|cpp|cs|go|rs|rb|php|swift|kt|sql|sh|xml|tex|log|rtf)?$/;
  async function read(said) {
    const p = await one(said), path = String(p), st = await fs.stat(path); if (st.isDirectory) return listDir(path); if (st.size > 25e6) fail("That file is too big to read.");
    const e = ext(path); let text = ""; if (e === "pdf" || e === "docx") text = (await readFile(new File([await fs.readFile(path)], base(path)))).text; else if (e === "doc" || e === "rtf" || e === "pages") text = (await run("/usr/bin/textutil", ["-convert", "txt", "-stdout", path])).out; else if (TEXT.test(e)) text = await fs.readFile(path, "utf8"); else fail(`${base(path)} is not something that can be read as text.`);
    if (!text?.trim()) fail(`${base(path)} has no text in it.`); text = redact(text); return `FILE ${base(path)}, in ${show(dir(path))}, changed ${new Date(st.mtimeMs).toLocaleDateString("en-CA")}\n${text.slice(0, 14000)}${text.length > 14000 ? "\n(cut here, it goes on)" : ""}${p.others?.length ? `\nOther close matches. ${p.others.map(o => o.name).join(", ")}` : ""}`;
  }
  async function listDir(said) { const p = String(await one(said, true)), l = (await list(p)).filter(e => !SECRET.test(e.name)); return `FOLDER ${show(p)}, ${l.length} things\n${l.slice(0, 60).map(e => `- ${e.name}${e.isDirectory ? " (folder)" : ""}`).join("\n")}`; }
  // A project's own git settings can name programs for git to run. These switch them off, and a project with its own filters is not checked at all.
  const git = (p, ...args) => run("/usr/bin/env", ["GIT_OPTIONAL_LOCKS=0", "GIT_NO_LAZY_FETCH=1", "GIT_ALLOW_PROTOCOL=none", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1", "/usr/bin/git", "--no-pager", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "log.showSignature=false", "-C", p, ...args]);
  async function gitState(p) {
    const own = await git(p, "config", "--show-scope", "--includes", "--get-regexp", "^filter\\."); if (own.code !== 1 && (own.code !== 0 || /^(local|worktree)\s/m.test(own.out))) return ["Git. This project runs its own programs through git, so it was not checked."];
    const g = await git(p, "status", "-sb", "--ignore-submodules=all"), l = await git(p, "log", "-4", "--pretty=%h %ar %s"); return ["Git. " + g.out.split("\n").slice(0, 16).join("\n"), "Last commits\n" + l.out];
  }
  async function status(said) {
    const p = await project(said), names = (await fs.readdir(p.path)).map(e => e.name), out = [`PROJECT ${p.name}, in ${show(dir(p.path))}`];
    if (names.includes(".git")) out.push(...await gitState(p.path)); else out.push("Not a git repo.");
    const pk = names.includes("package.json") ? JSON.parse(await fs.readFile(J(p.path, "package.json"), "utf8").catch(() => "{}")) : null; if (pk) out.push(`Node. Scripts are ${Object.keys(pk.scripts ?? {}).join(", ") || "none"}. ${names.includes("node_modules") ? "Packages are installed." : "Packages are not installed yet."}`);
    if (names.some(n => n.endsWith(".py")) || MARK.python.some(m => names.includes(m))) out.push(`Python. ${names.includes(".venv") || names.includes("venv") ? "Has an environment." : "No environment yet."} ${names.includes("requirements.txt") ? "Has requirements.txt." : ""}`); out.push("Files. " + names.filter(n => !n.startsWith(".")).slice(0, 30).join(", ")); return out.join("\n");
  }

  /* ---------- making new things ---------- */
  const clean = s => String(s ?? "").replace(/[/\\:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80);
  async function free(p) { if (!await fs.exists(p)) return p; const e = ext(p), b = e ? p.slice(0, -e.length - 1) : p; for (let i = 2; i < 100; i++) { const q = `${b} ${i}${e ? "." + e : ""}`; if (!await fs.exists(q)) return q; } fail("There are too many copies already."); }
  async function env(said) {
    const p = await project(said), names = (await fs.readdir(p.path)).map(e => e.name); await safe(p.path); if (names.includes(".venv") || names.includes("venv")) return { said: `${p.name} already has an environment.`, name: p.name, path: p.path };
    const r = await sh('python3 -m venv "$1/.venv"', [p.path], { ms: 120000 }); if (r.code) fail(`Python could not make the environment. ${(r.err || r.out).slice(-300)}`); projCache = null;
    return { said: `Made a Python environment in ${p.name}.`, name: p.name, path: p.path, next: names.includes("requirements.txt") ? { path: p.path, name: p.name, cmd: ".venv/bin/pip install -r requirements.txt" } : null };
  }
  async function newProject(name, kind = "python") {
    const n = clean(name).toLowerCase().replace(/\s+/g, "-") || fail("It needs a name."), root = await fs.exists(J(home, "Projects")) ? J(home, "Projects") : J(home, "Desktop"), p = J(root, n); if (await fs.exists(p)) fail(`There is already a ${n} folder.`);
    kind = /node|java|react|type/i.test(kind) ? "node" : "python"; await fs.mkdir(p, { recursive: true }); await fs.writeFile(J(p, "README.md"), `# ${n}\n`);
    if (kind === "python") { await fs.writeFile(J(p, "main.py"), 'def main():\n    print("It works")\n\n\nif __name__ == "__main__":\n    main()\n'); await fs.writeFile(J(p, "requirements.txt"), ""); await fs.writeFile(J(p, ".gitignore"), ".venv/\n__pycache__/\n.env\n.DS_Store\n"); }
    else { await fs.writeFile(J(p, "package.json"), JSON.stringify({ name: n, version: "0.1.0", private: true, type: "module", scripts: { start: "node index.js" } }, null, 2) + "\n"); await fs.writeFile(J(p, "index.js"), 'console.log("It works");\n'); await fs.writeFile(J(p, ".gitignore"), "node_modules/\n.env\n.DS_Store\n"); }
    await run("/usr/bin/git", ["-C", p, "init", "-q"]).catch(() => {}); let made = ""; if (kind === "python") { const r = await sh('python3 -m venv "$1/.venv"', [p], { ms: 120000 }).catch(() => ({ code: 1 })); made = r.code ? " The Python environment did not get made." : " with its own Python environment"; } projCache = null;
    const a = await app("vs code"); if (a) await openIn(a, p).catch(() => {}); return { said: `Made ${n} in ${base(root)}${made}${a ? ", and it is open in VS Code" : ""}.`, name: n };
  }
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // Other tools obey files with these names, so the team never writes one on its own.
  const ORDERS = /^(claude|agents?|gemini|qwen|warp|skill|copilot-instructions|cursorrules|.*\.(instructions|prompt)|.*requirements.*|constraints|cmakelists)(\..*)?( \d+)?\.(md|txt)$/i;
  // True for a project and anything inside one. When it can't tell, the answer is yes, so you get asked.
  async function inProject(d) {
    try { const H = await fs.realpath(home); let p = await fs.realpath(d); if (p !== H && !p.startsWith(H + "/")) return true; for (;; p = dir(p)) { if (Object.values(marks(await fs.readdir(p))).some(Boolean)) return true; if (p === H) return false; } } catch { return true; }
  }
  async function save(where, name, text) {
    const d = String(await one(where || "Desktop", true)); let n = clean(name) || "Note.md"; if (!/\.(docx|md|txt)$/i.test(n)) n = n.replace(/\.[a-z0-9]{1,5}$/i, "") + ".docx"; if (ORDERS.test(n)) fail(`Other tools take orders from ${n}, so make that one yourself.`); const p = await free(await safe(J(d, n), { write: true }));
    if (/\.docx$/i.test(p)) { const h = `<html><head><meta charset="utf-8"><style>body{font:11pt Helvetica}h1{font-size:18pt}h2{font-size:13pt}</style></head><body>${text.split("\n").map(l => /^#+ /.test(l) ? `<h${Math.min(3, l.match(/^#+/)[0].length)}>${esc(l.replace(/^#+ /, ""))}</h${Math.min(3, l.match(/^#+/)[0].length)}>` : /^[-*•] /.test(l) ? `<p>• ${esc(l.slice(2))}</p>` : `<p>${esc(l.replace(/\*\*/g, "")) || "&nbsp;"}</p>`).join("")}</body></html>`, tmp = J(await desktop.os.tmpdir(), `panel-${Date.now()}.html`); await fs.writeFile(tmp, h); const r = await run("/usr/bin/textutil", ["-convert", "docx", "-output", p, tmp]); fs.rm(tmp).catch(() => {}); if (r.code) fail("The Word file could not be made."); }
    else if (await inProject(d)) return { ask: { label: "Save it", show: `${base(p)}\nin ${show(d)}\n\n${text}`, go: async () => { const q = await free(p); await fs.writeFile(q, text + "\n"); return { said: `Saved ${base(q)} in ${base(d)}.` }; } } };
    else await fs.writeFile(p, text + "\n"); return { said: `Saved ${base(p)} in ${base(d)}.`, path: p, name: base(p) };
  }

  /* ---------- things that wait for your press ---------- */
  const NEVER = /\bsudo\b|\brm\b|\bdd\b|mkfs|diskutil|\bshutdown\b|\breboot\b|\bkillall\b|\bsecurity\b|keychain|\bchmod\b|\bchown\b|\blaunchctl\b|\bdefaults\b|osascript|\bssh\b|\bscp\b|\/\.ssh|\.env\b|(curl|wget)[^|;&]*\|\s*(ba|z)?sh|\beval\b|base64|>\s*\/|git\s+push\s+.*(-f|--force)|git\s+(reset\s+--hard|clean)|:\(\)\s*\{/i;
  async function plan(p) {
    const v = p[0].toLowerCase();
    if (v === "run") { const pj = await project(p[1]), cmd = p.slice(2).join(" | ").trim() || fail("There was no command."); await safe(pj.path); if (NEVER.test(cmd)) fail("That one's better run by you, in Terminal."); return { label: "Run it", show: `${cmd}\nin ${pj.name}`, go: async () => { const act = '[ -f .venv/bin/activate ] && . .venv/bin/activate; [ -f venv/bin/activate ] && . venv/bin/activate; '; const r = await sh(act + cmd, [], { cwd: pj.path, ms: 180000 }), t = (r.out + (r.err ? "\n" + r.err : "")).trim(); return { said: r.late ? "It ran for three minutes, so it was stopped." : r.code ? "It finished with an error." : "Done, it ran.", results: `${ME.name} pressed Run. COMMAND ${cmd}\nExit code ${r.code ?? "stopped after 3 minutes"}\n${redact(t).slice(-3500) || "It printed nothing."}`, bad: !!r.code }; } }; }
    if (v === "claude") { const pj = await project(p[1]), job = p.slice(2).join(" | ").trim() || fail("There was no job."); await safe(pj.path); return { label: "Start Claude Code", show: `${job}\nin ${pj.name}`, go: async () => { const t = await desktop.os.tmpdir(), id = Date.now(), a = J(t, `panel-${id}.txt`), b = J(t, `panel-${id}.command`), q = s => `'${s.replace(/'/g, `'\\''`)}'`; await fs.writeFile(a, job); await fs.writeFile(b, `#!/bin/zsh -l\ncd ${q(pj.path)} && clear && claude "$(cat ${q(a)})"\n`); await run("/bin/chmod", ["+x", b]); await run("/usr/bin/open", ["-a", "Terminal", b]); return { said: `Claude Code is starting in ${pj.name}.` }; } }; }
    const f = String(await one(p[1])), n = base(f);
    if (v === "trash") return { label: "Move to Trash", show: `${n}\nfrom ${show(dir(f))}`, go: async () => { await shell.trashItem(f); return { said: `${n} is in the Trash.` }; } };
    if (v === "rename") { let to = clean(p[2]) || fail("It needs a new name."); if (!ext(to) && ext(n)) to += "." + ext(n); const t = J(dir(f), to); return { label: "Rename it", show: `${n}\nto ${to}`, go: async () => { if (await fs.exists(t)) fail(`There is already a ${to} there.`); await fs.rename(f, await safe(t, { write: true })); return { said: `Renamed to ${to}.` }; } }; }
    if (v === "move" || v === "copy") { const d = String(await one(p[2], true)); return { label: v === "move" ? "Move it" : "Copy it", show: `${n}\nto ${show(d)}`, go: async () => { const t = J(d, n); if (await fs.exists(t)) fail(`${base(d)} already has a ${n}.`); if (v === "move") await fs.rename(f, t); else await run("/bin/cp", ["-Rn", f, t]); return { said: `${v === "move" ? "Moved" : "Copied"} ${n} to ${base(d)}.` }; } }; }
    fail("That is not something the team can do yet.");
  }

  /* ---------- the outside world, without Claude's web search ---------- */
  const curl = async url => { const r = await run("/usr/bin/curl", ["-sL", "--compressed", "--max-time", "10", "--max-filesize", "4000000", "-A", "Mozilla/5.0 (Macintosh) ThePanel/1.0", url], { ms: 13000 }); if (r.code || !r.out) throw Error("no answer"); return r.out; };
  const ago = d => { const h = (Date.now() - +new Date(d)) / 36e5; return !(h >= 0) ? "" : h < 1 ? "just now" : h < 24 ? `${Math.round(h)} hours ago` : `${Math.round(h / 24)} days ago`; };
  async function rss(url, from, n) { const x = new DOMParser().parseFromString(await curl(url), "text/xml"); return [...x.querySelectorAll("item, entry")].slice(0, n).map(i => { const t = i.querySelector("title")?.textContent.trim() ?? "", s = i.querySelector("source")?.textContent, l = i.querySelector("link"); return { t: s ? t.replace(new RegExp(`\\s+-\\s+${s.replace(/[^\w ]/g, ".")}$`), "") : t, from: s || from, when: ago(i.querySelector("pubDate, published, updated")?.textContent), u: l?.textContent.trim() || l?.getAttribute("href") || "" }; }).filter(i => i.t); }
  const EDITION = `hl=en-${ME.country}&gl=${ME.country}&ceid=${ME.country}:en`;
  const topicFeed = (q, days = 4) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ` when:${days}d`)}&${EDITION}`;
  async function news(topic) {
    const jobs = topic ? [rss(topicFeed(topic), "News", 10)] : [curl("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=7").then(t => JSON.parse(t).hits.map(h => ({ t: h.title, from: "Hacker News", when: ago(h.created_at), u: h.url || `https://news.ycombinator.com/item?id=${h.objectID}` }))), rss("https://techcrunch.com/feed/", "TechCrunch", 5), rss(`https://news.google.com/rss?${EDITION}`, "News", 7), ...ME.follow.map(t => rss(topicFeed(t, 2), t, 2))];
    const got = (await Promise.allSettled(jobs)).flatMap(r => r.status === "fulfilled" ? r.value : []); if (!got.length) fail("The news sites did not answer."); const had = new Set(); return got.filter(i => !had.has(i.t) && had.add(i.t));
  }
  const SKY = { 0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "cloudy", 45: "foggy", 48: "foggy", 51: "drizzling", 53: "drizzling", 55: "drizzling", 61: "raining a bit", 63: "raining", 65: "raining hard", 66: "icy rain", 67: "icy rain", 71: "snowing a bit", 73: "snowing", 75: "snowing hard", 77: "snowing", 80: "showers", 81: "showers", 82: "heavy showers", 85: "snow showers", 86: "heavy snow showers", 95: "thunderstorms", 96: "thunderstorms", 99: "thunderstorms" };
  async function weather() {
    const { name: town, lat: la, lon: lo } = ME.town, d = JSON.parse(await curl(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3`)), c = d.current, y = d.daily, r = Math.round, sky = k => SKY[k] ?? "mixed", deg = n => n < 0 ? `minus ${-n}` : String(n);
    return { town, temp: r(c.temperature_2m), feels: r(c.apparent_temperature), sky: sky(c.weather_code), hi: r(y.temperature_2m_max[0]), lo: r(y.temperature_2m_min[0]), wet: y.precipitation_probability_max[0], deg, text: `${town}. Now ${r(c.temperature_2m)} C, feels like ${r(c.apparent_temperature)}, ${sky(c.weather_code)}, wind ${r(c.wind_speed_10m)} km/h. ` + y.time.map((t, i) => `${t} high ${r(y.temperature_2m_max[i])}, low ${r(y.temperature_2m_min[i])}, ${sky(y.weather_code[i])}, ${y.precipitation_probability_max[i]} percent chance of rain or snow`).join(". ") };
  }
  // A real web question goes to Claude Code on your Mac, if you have it, with web search as its only tool. Otherwise news and Wikipedia.
  let cli = null;
  async function lookup(q) {
    q = q.replace(/\s+/g, " ").slice(0, 300); cli ??= (await sh("command -v claude", [], { ms: 9000 }).catch(() => ({ out: "" }))).out.trim().split("\n").pop();
    if (cli?.startsWith("/")) { const ask = `Search the web and answer in under 90 words, plain text, with the date of what you found. Say how sure you are. End with up to 3 source links, one per line.\nQuestion. ${q}`, tmp = await desktop.os.tmpdir(), go = extra => sh(`claude -p "$1" --tools WebSearch --allowedTools WebSearch --model haiku --output-format json ${extra}`, [ask], { cwd: tmp, ms: 75000 }).catch(() => null);
      let r = await go("--strict-mcp-config --safe-mode --no-session-persistence"); if (r && r.code && /unknown option/i.test(r.err)) r = await go("--strict-mcp-config");
      try { const t = JSON.parse(r.out); if (!t.is_error && t.result) { note("lookup", "claude"); return { text: t.result.slice(0, 2500), links: [...t.result.matchAll(/https?:\/\/[^\s)\]>"]+/g)].map(m => m[0].replace(/[.,]$/, "")).slice(0, 3) }; } } catch { /* use the plain way */ } note("lookup", "plain " + (r?.late ? "late" : r?.code ?? "")); }
    const [n, w] = await Promise.allSettled([rss(topicFeed(q, 60), "News", 6), curl(`https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=2&prop=extracts|info&inprop=url&exintro=1&explaintext=1&exchars=700&gsrsearch=${encodeURIComponent(q)}`).then(t => Object.values(JSON.parse(t).query?.pages ?? {}))]), news = n.value ?? [], wiki = w.value ?? [];
    if (!news.length && !wiki.length) fail("Nothing came back from the web."); return { text: [...wiki.map(p => `Wikipedia, ${p.title}. ${p.extract}`), ...news.map(i => `${i.from}, ${i.when}. ${i.t}`)].join("\n"), links: [...wiki.map(p => p.fullurl), ...news.map(i => i.u)].filter(Boolean).slice(0, 3) };
  }
  const music = what => { const c = { play: "play", pause: "pause", next: "next track" }[what]; return app("spotify").then(a => run("/usr/bin/osascript", ["-e", `tell application "${a ? "Spotify" : "Music"}" to ${c}`])).then(r => { if (r.code) fail("Spotify did not answer. It may need your OK the first time."); return { said: "" }; }); };

  // One MAC row in, one answer out. { said } is done, { results } goes back to the team, { ask } waits for a press.
  async function act(p) {
    await ready(); const v = (p[0] ?? "").toLowerCase().trim();
    if (v === "open") { const r = await open(p[1], p[2]); return { said: r.said, name: r.name }; }
    if (v === "find") { const f = await find(p[1] ?? "", p[2]); return { results: f.length ? `FOUND for "${p[1]}"\n${f.map(x => `- ${x.name}, in ${show(dir(x.path))}, changed ${new Date(x.at).toLocaleDateString("en-CA")}. Path ${x.path.replace(home, "~")}`).join("\n")}` : `Nothing like "${p[1]}" was found${p[2] ? " in " + p[2] : ""}.` }; }
    if (v === "list") return { results: await listDir(p[1]) }; if (v === "read") return { results: await read(p[1]) }; if (v === "status") return { results: await status(p[1]) };
    if (v === "projects") { const l = await projects(/py/i.test(p[1] ?? "") ? "python" : /node|js/i.test(p[1] ?? "") ? "node" : null); return { results: l.length ? "PROJECTS, newest first\n" + l.slice(0, 20).map(x => `- ${x.name}, ${[x.python && "python", x.node && "node"].filter(Boolean).join(" and ") || "code"}${x.python ? x.venv ? ", has an environment" : ", no environment" : ""}, in ${show(dir(x.path))}`).join("\n") : "No projects were found." }; }
    if (v === "env") { const r = await env(p[1]); return { said: r.said, ask: r.next && { label: "Install its packages", show: `${r.next.cmd}\nin ${r.next.name}`, go: (await plan(["run", r.next.path, r.next.cmd])).go } }; }
    if (v === "new project") return newProject(p[1], p[2]); if (v === "play") return music({ pause: "pause", next: "next" }[(p[1] ?? "").toLowerCase()] ?? "play"); return { ask: await plan(p) };
  }
  return { ready, act, open, save, news, weather, lookup, music, projects, run, sh, get home() { return home; }, state: () => desktop.permissions.state("full-access").catch(() => "unavailable") };
}
if (typeof module !== "undefined") module.exports = { macTools };
