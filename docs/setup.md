# Setting Up The Panel

## What you need

- A Mac, with the [Claude desktop app](https://claude.com/download) and
  [Claude Code](https://claude.com/claude-code) signed in to the same account, on a plan that can
  publish artifacts and install them as apps
- [Node](https://nodejs.org), only if you want the fuller voices

Everyone needs a copy of their own. Claude only lets an artifact use your files and run commands
when it belongs to you or your organization, so a shared link can't do it.

## 1. Get the code

```bash
git clone https://github.com/nakulpatel0306/the-panel.git
cd the-panel
./scripts/fetch-models.sh
```

The script downloads the listening model, the light voices and their engine, about 75 MB, and
refuses any file whose checksum is wrong. It's safe to run again if it stops.

## 2. Make it yours

Open `app/config.js`. The name, `about` line and town matter most. The rest is optional: news topics
to follow, extra folders to search for projects, sites you open by name.

Anything longer goes in the app later, under **Notes**. Put a heading in capitals above each part,
such as `GOALS`, `SCHOOL`, `MY DAYS`, `LIFE`, `WORK`, `PROJECTS`, `PEOPLE` or `MONEY`, and that part is
only sent when your question touches it.

## 3. Publish your copy

Run `claude` in the project folder and ask:

> Publish the app folder as a new artifact called The Panel, and declare the capabilities in
> capabilities.json.

The folder is about 80 MB, so Claude may send it in two parts. It's private to you. If you don't use Google Calendar, Gmail, Claude Docs or scheduled runs, take
their lines out of `capabilities.json` first.

## 4. Install it

1. Open the artifact in the Claude desktop app and choose **Install as app** from its menu.
2. Open **The Panel** from your apps and press **Turn them on**.
3. Say yes to what it asks for. Each permission can be refused, and the app works without it:

| Permission | What it's for |
| --- | --- |
| Full access | Finding, opening and saving files, running commands you've approved, the fuller voices |
| Overlay | Floating over other windows |
| Shortcuts | Option-Shift-T to talk |
| Menu bar | The menu bar item |
| Notifications | Reminders |

macOS asks separately for the microphone the first time you talk.

## The fuller voices

The light voices work straight away. For better ones, the app offers a free download of about 450 MB,
also under **Settings**. It installs Kokoro and its engine in
`~/Library/Application Support/The Panel/voice` and runs there. Delete that folder to remove it.

## Trackers

Dex, Sol and the raised hands can read up to four sheets kept in Claude Docs. Add the ones you have
to `sheets` in `config.js`:

```js
sheets: {
  jobs: { proj: "project id", node: "sheet node id", sheet: "Sheet1", range: "A1:K200" }
}
```

The first row has the column names. These are the ones the team looks for:

| Sheet | Columns |
| --- | --- |
| `jobs` | Company, Role, Status (Found, Applied, Interview, Offer, Rejected or Skipped), Score, Next step, Next date |
| `people` | Name, Company, Role, Stage, Next step, Next date, Real reason to talk |
| `goals` | Goal, What counts, So far, Target |
| `log` | Any columns. The last four rows are read |

Dates are written as `2026-03-05`. Ask Claude for the ids of a sheet it can open.

## Scheduled runs

If you have scheduled Claude runs, they're listed under **Runs** and can be started early. One named
`Panel jobs` gets the big jobs you hand over. Set `nightRun` in `config.js` to the name of the run
that should get your night check-in.

## Updating

Pull the new code, run `./scripts/fetch-models.sh`, and ask Claude to publish the `app` folder to the
same artifact. The app picks it up the next time it opens and asks for its permissions again.

## Fixes

- **"I can't reach Claude from here."** The page is open outside Claude. Open it on claude.ai or as
  the installed app.
- **They type instead of talking.** Check that **Speak out loud** is on under **Settings**. The voices
  take a few seconds to load the first time.
- **The mic does nothing.** Allow The Panel or Claude under System Settings > Privacy & Security >
  Microphone.
- **"Using your Mac is not allowed yet."** Open the app's **Permissions** menu and turn on full
  access. Claude asks again after each new version.
- **It can't find a project.** Add the folder it's in to `folders` in `config.js`.

## Removing it

Quit The Panel, drag it from `~/Applications/Claude Apps` to the Trash and delete the artifact on
claude.ai. If you installed the fuller voices, delete
`~/Library/Application Support/The Panel` too.
