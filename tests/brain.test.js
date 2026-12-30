import { expect, test } from "bun:test";
const B = require("../app/brain.js");
const { ME } = require("../app/config.js");

const at = new Date("2026-03-04T10:00"); // a Wednesday

test("small things are understood without asking Claude", () => {
  expect(B.quickIntent("what time is it").do).toBe("time");
  expect(B.quickIntent("What's the weather?").do).toBe("weather");
  expect(B.quickIntent("set a timer for 25 minutes")).toEqual({ do: "timer", min: 25, label: "" });
  expect(B.quickIntent("open my budget folder")).toEqual({ do: "open", what: "my budget folder", app: "" });
  expect(B.quickIntent("open my latest project in VS Code").app).toBe("VS Code");
  expect(B.quickIntent("pause the music")).toEqual({ do: "music", what: "pause" });
  expect(B.quickIntent("remind me to call mom tomorrow at 5").remind).toBe(true);
});

test("real questions still go to Claude", () => {
  expect(B.quickIntent("open the report and summarise it")).toBeNull();
  expect(B.quickIntent("should I take the job")).toBeNull();
});

test("a typed task picks up its day, time, repeat and area", () => {
  expect(B.quickTask("+ call mom tomorrow at 5 #personal", at)).toEqual({ text: "Call mom", area: "Personal", due: "2026-03-05T17:00", repeat: "" });
  expect(B.quickTask("study for the midterm friday", at)).toMatchObject({ area: "School", due: "2026-03-06" });
  expect(B.quickTask("gym every weekday at 6pm", at)).toMatchObject({ repeat: "weekdays", due: "2026-03-04T18:00" });
});

test("a name at the start picks who answers, misheard or not", () => {
  expect(B.callsOn("hey Milo, what's up")).toEqual({ to: "MILO", rest: "what's up" });
  expect(B.callsOn("juneau quiz me").to).toBe("JUNO");
  expect(B.callsOn("quiz me")).toBeNull();
});

test("noise from the mic isn't sent", () => {
  for (const x of ["", "thank you", "uh", "the the the the the"]) expect(B.worthIt(x)).toBe(false);
  expect(B.worthIt("what's on tomorrow")).toBe(true);
});

test("answers are read row by row as they arrive", () => {
  const read = B.rowReader(), all = "MILO>YOU: Yeah, Dex has that.\nDEX>MILO: On it.\nTASK: Send resume | Career | 2026-03-05 |\nDRAFT: Note\nHi there,\nsecond line\nEND\n";
  expect(read(all.slice(0, 20), false)).toEqual([]);
  const rows = read(all, true);
  expect(rows.map(r => r.kind)).toEqual(["line", "line", "task", "draft"]);
  expect(rows[0]).toMatchObject({ w: "MILO", t: "YOU", x: "Yeah, Dex has that." });
  expect(rows[1]).toMatchObject({ w: "DEX", t: "MILO" });
  expect(rows[3].body).toBe("Hi there,\nsecond line");
});

test("the prompt is about whoever config.js names", () => {
  const p = B.buildPrompt({ about: "", notes: [], history: [], said: "hi", now: "now", mac: true, teach: true, guide: true });
  expect(p).toContain(`${ME.name} says: hi`);
  expect(p).not.toMatch(/undefined|\$\{/);
});

test("only the parts of the notes that matter go along", () => {
  const about = "Sam likes short answers.\nGOALS\nFind an internship\nMONEY\nSaving for a bike\nLIFE\nPlays tennis";
  expect(B.aboutFor(about, "help me with a job")).toContain("internship");
  expect(B.aboutFor(about, "help me with a job")).not.toContain("tennis");
  expect(B.aboutFor(about, "help me with a job")).toContain("short answers");
});
