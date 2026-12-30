// Everything about you, in one place. Change this before you publish your copy.
// Longer notes about yourself go in the app under Notes, where they're saved to your own private database.
const ME = {
  name: "Sam",
  pronouns: "they/them",
  about: "a software developer and a student", // finishes the sentence "Sam is ..."

  // For the weather, and which edition of the news to read
  town: { name: "Toronto", lat: 43.65, lon: -79.38 },
  country: "CA",
  // Extra topics that get two headlines each when you ask for the news, like "Formula 1"
  follow: [],

  // Places to look for projects, on top of Projects, Desktop, Documents, Developer and the like. Relative to your home folder.
  folders: [],
  // Sites you open by name, like { portal: "https://portal.example.edu" }
  sites: {},

  // Google calendars to read. New events go on the last one.
  calendars: ["primary"],
  // Optional trackers, kept as sheets in Claude Docs. See "Trackers" in docs/setup.md.
  sheets: {},
  // What your scheduled Claude runs do, by exact name, like { "Morning plan": "Reads your calendar, then sends today's plan." }
  runs: {},
  // The scheduled run that should get your night check-in, if you have one
  nightRun: ""
};
if (typeof module !== "undefined") module.exports = { ME };
