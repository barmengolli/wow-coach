# WoW Coach

Reads your World of Warcraft combat logs, keeps a summary of every Mythic+ key and raid pull, and shows what to work on. One player, one password.

## How it works

1. `uploader/` runs on your PC. It reads new combat logs and sends a short summary of each run. The logs themselves never leave your PC. Other players' names are scrambled before anything is sent, and only the friends you star are saved by name.
2. Supabase keeps the summaries in one table, `runs`, and the friends you star in `friends`.
3. The site on Vercel shows them. Only the site's server can read the database.

## Set it up

**1. Database.** In Supabase, open SQL Editor, paste all of `supabase/schema.sql` and run it.

**2. Site.** In Vercel, import this repo and add four environment variables before you deploy:

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Your project's URL, like `https://abcd.supabase.co` |
| `SUPABASE_SECRET_KEY` | A **secret** key from Project Settings, API Keys. It starts with `sb_secret_`. |
| `APP_PASSWORD` | What you'll type to open the site. Make it long. |
| `UPLOAD_TOKEN` | Any long random text. The uploader uses it. |

For the Rival page, also add `WCL_CLIENT_ID` and `WCL_CLIENT_SECRET` from Warcraft Logs, Settings, Web API. Everything else works without them.

**3. Your PC.** You need Node 22 or newer and Git.

```powershell
git clone https://github.com/barmengolli/wow-coach.git
cd wow-coach
node uploader/sync.mjs
```

The first run asks for your Logs folder, the site's address and the upload token, then sends the whole season. That takes a few minutes. After that, double-click `uploader\sync.cmd` when you finish playing. Only new logs are read, a few at the same time.

**Optional: every night.** This runs it at 11:45 PM if your PC is on. Run it once in PowerShell, from the `wow-coach` folder:

```powershell
$action = New-ScheduledTaskAction -Execute "$PWD\uploader\sync.cmd" -Argument "--quiet"
$when = New-ScheduledTaskTrigger -Daily -At 11:45PM
Register-ScheduledTask -TaskName "WoW Coach" -Action $action -Trigger $when
```

## When something changes

- **New season:** add it to the end of `data/seasons.json` with its start date, the day keys opened (`keys`), dungeon timers and raid instance IDs. It gets its own tab, and `sync.cmd` picks up its logs by itself.
- **A patch changes a cooldown, or you play a new spec:** edit `data/specs.json`. Specs without cooldowns listed still get everything else.
- **New upload token:** `sync.cmd` asks for it and reads every log again, because the scrambled names depend on it.
- **Either file changed:** raise `VERSION` in `uploader/parser.mjs` and set `SINCE` to the first day it matters. `sync.cmd` gets the change and reads the logs from that day again by itself.

## Work on it

```
npm install
npm run dev     # needs the four variables in .env.local
npm test        # checks the log reader
```
