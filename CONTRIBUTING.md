# Contributing

Issues and pull requests are welcome. Run `bun test tests` before opening a PR; CI runs the same
tests and checks that the model downloads still match.

The Panel only claims what's been checked to work. If a change touches the desktop app, try it in an
installed copy and say how you tested it in the PR.

## Layout

There's no build step. The files in `app/` are what gets published, loaded in this order:

```
config.js   who the owner is. Nothing personal belongs in any other file
brain.js    prompts, quick answers, reading rows, tasks and dates. No screen code
ears.js     listening
voices.js   speaking
mac.js      everything the team can do on the Mac
real.js     setting up the fuller voices
app.js      the screen, the conversation, saving, the desktop window
```

## Teaching the team something new

Claude answers in rows such as `TASK: ...`. To add one:

1. Describe it in `CORE` in `brain.js`, in one line. This goes out with every question, so keep it short.
2. Add its name to `VERB`.
3. Handle it in `doRows` in `app.js`. If Claude needs something back first, add it to `fetches` and
   `fetchRow` instead.
4. Add a test to `tests/brain.test.js`.

## Answering without Claude

Add a pattern to `quickIntent` in `brain.js` and its answer to `quick` in `app.js`. Keep patterns
strict: a real question that gets caught by mistake is worse than one more call.

## Adding something to the Mac tools

1. Add it to `act` in `mac.js`, and to `MACRULES` in `brain.js`.
2. Pass every path through `safe()`.
3. Looking and opening can happen at once. Anything that changes or runs something goes in `plan()`,
   which waits for a button.
4. Add a test to `tests/mac.test.js`, including what it should refuse.

## The website

`site/` is plain HTML, deployed by GitHub Actions on every push to `main`. Preview it with
`bunx serve site`. The voices on it were recorded with the app's own Kokoro voices.

## The icon

`art/icon.py` renders the five bars in Blender and `art/tile.py` sets them on the tile. The menu bar
version is drawn by `drawIcon` in `app.js`.
