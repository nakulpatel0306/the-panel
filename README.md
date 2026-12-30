# The Panel - A Team Of Five AI Characters For Your Mac

**[Meet the team on the website](https://nakulpatel0306.github.io/the-panel/)**, where you can hear them talk, or jump to
[setting up your own](docs/setup.md).

Five liquid-chrome characters float on your Mac. Talk or type, and they answer out loud, each in
their own voice, and talk to each other about it. They keep your tasks and reminders, find and open
your files and projects, read documents and look things up. It runs on your own Claude plan, and one
Claude call plays the whole team, so there's no API key and no bill per voice.

![The Panel's full window: the five characters under a speech bubble from Dex, with today's tasks at the side](docs/app.jpg)

## At a Glance

- **Stack:** plain JavaScript, HTML canvas and Web Audio (no framework, no build step), Claude artifacts, ONNX Runtime, Moonshine, KittenTTS, Kokoro, Blender for the icon
- **Platforms:** macOS, through the Claude desktop app. In a browser it still talks and keeps tasks, without the Mac tools
- **Context:** Built for my own days, then cleaned up so anyone can run a copy
- **State:** Complete, and open to issues and pull requests

## The Team

| | Looks after | Thinks in |
| --- | --- | --- |
| **Milo** | Everyday things, and who should answer | What you need right now |
| **Sol** | Your days and life | Time and energy |
| **Dex** | Your career | Odds and next moves |
| **Juno** | School, and how you come across | The basics, explained simply |
| **Remy** | Code, projects and money | Trade-offs and numbers |

Talk to Milo about anything and he brings in whoever fits. Say a name, or tap a head, to go straight
to one of them.

## Features

- **They talk to each other.** Real disagreements that end in one suggestion. "Let them talk" starts
  a conversation about your week that you can jump into
- **Hands-free.** Option-Shift-T opens the mic from any app, and it listens again after they ask you
  something
- **Tasks, reminders and focus timers.** Say it, or type `+ call mom tomorrow at 5`. Everything they
  add can be undone
- **Raised hands.** A character puts a hand up when an event is close, school work is due or a
  follow-up is late. Those checks run on your Mac and use nothing until you tap
- **Your Mac, in loose words.** "Open my latest project in VS Code", "find my resume", "where was I
  in the dashboard project"
- **Files.** Drop in a PDF, Word document, picture, spreadsheet export or code and ask about it
- **Calendar, email and trackers.** Read through your own Claude connectors, if you allow them
- **Quizzes, mock interviews and drafts.** One question at a time, and drafts you can copy
- **Two sizes on the desktop.** A slim bar or a card with everyone in it, always on top

## How One Question Works

1. **Quick things stop here.** The time, weather, timers, reminders, typed tasks, music and opening
   things are matched on your Mac and never reach Claude.
2. **The prompt carries only what the words call for.** Ask about tomorrow and your calendar goes
   along. Your emails don't, only how many are unread.
3. **One call writes everyone's lines.** The answer is plain rows, read as they stream in:
   ```
   DEX>YOU: Interview first. You can't get an extension on an interview.
   JUNO>DEX: The essay's half done, though. Give me nine to eleven.
   TASK: Finish the essay | School | 2026-03-05 09:00 |
   ```
4. **Rows become speech and actions.** If the team needs a file, the news or a tracker, it writes a
   row asking for it, the app fetches it, and they carry on. That can happen up to four times.

## What It Can and Can't Do on Your Mac

| | |
| --- | --- |
| **Right away** | Open apps, files, folders, sites and projects, find and read files, check a project's git status, play music |
| **New things only** | New Python or Node project, virtual environment, saving a Word, Markdown or text file. Nothing is ever overwritten |
| **After you press a button** | Save a text file in a code project. Move, copy, rename, trash, run a command, start Claude Code on a job |
| **Never** | Read keys, passwords, `.env` files, hidden files, Library or anything outside your home folder. Run `sudo`, `rm`, a force push and the like. Send, post, apply or buy |

These rules live in [`app/mac.js`](app/mac.js), and [`tests/mac.test.js`](tests/mac.test.js) checks them on a
throwaway home folder.

## Privacy

- **Speech stays on your Mac.** In the desktop app, Moonshine turns your voice into words and
  KittenTTS or Kokoro speak the answers, all on the computer. In a browser, Claude's own dictation
  and voices are used instead
- **Questions go to Claude**, with the tasks, notes, calendar or file text they need
- **Tasks, notes and chats** are saved in your copy's private database, readable only by you
- **Weather** sends your town's location to Open-Meteo. **News** comes from Google News, Hacker News
  and TechCrunch. **Lookups** go through Claude Code's web search, or Wikipedia and Google News without it

## Project Structure

```
.
├── app/                  # The app, published as it is
│   ├── config.js         # Everything about you: name, town, folders, sites
│   ├── brain.js          # Prompts, quick answers, reading the rows, tasks and dates
│   ├── app.js            # The characters, the conversation, the window and the side panel
│   ├── mac.js            # What the team can do on the Mac, and what it can't
│   ├── ears.js           # Listening, with ear/ running Moonshine in a worker
│   ├── voices.js         # Speaking, with voice/ and light/ running KittenTTS in a worker
│   ├── real.js           # Sets up and runs the fuller Kokoro voices (real/) through Node
│   └── check.js          # Self check: open the page with #check
├── capabilities.json     # What the published copy is allowed to use
├── art/                  # The icon, rendered in Blender
├── docs/setup.md         # Setting up, trackers, fixes
├── scripts/fetch-models.sh
├── site/                 # The website, deployed to GitHub Pages
└── tests/
```

## Set Up Your Own

The Panel is a [Claude artifact](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) that installs as a Mac app, so
everyone runs a private copy.

1. Get the code and the speech models (about 75 MB, checked by SHA-256):
   ```bash
   git clone https://github.com/nakulpatel0306/the-panel.git
   cd the-panel
   ./scripts/fetch-models.sh
   ```
2. Put your name and town in `app/config.js`.
3. Run `claude` in the folder and ask it to *publish the app folder as a new artifact called The
   Panel, and declare the capabilities in capabilities.json*.
4. Open it in the Claude desktop app, choose **Install as app**, then press **Turn them on**.

The [setup guide](docs/setup.md) has the details.

## Running Locally

`bunx serve app` shows the page and the characters, but they can only think inside Claude, so
questions need a published copy. Run the tests with `bun test tests`.

## Credits

The models aren't in this repo, apart from Kokoro's small voice files. The script downloads the rest
from their makers.

| | Used for | License |
| --- | --- | --- |
| [Moonshine](https://github.com/moonshine-ai/moonshine) tiny | Listening | MIT (English models) |
| [KittenTTS](https://github.com/KittenML/KittenTTS) nano | The light voices | Apache 2.0 |
| [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) | The fuller voices | Apache 2.0 |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | Running the models | MIT |
| [phonemizer.js](https://github.com/xenova/phonemizer.js) | Turning words into sounds, built on eSpeak NG | Apache 2.0 (eSpeak NG is GPL 3.0) |

The website's fonts, Unbounded and Geist, are under the SIL Open Font License.

## Contributing

Ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT, see [LICENSE](LICENSE). Not made or endorsed by Anthropic.
