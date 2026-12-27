# WoW Coach

Personal app for one player. Keep it small: Benjamin wants to spend his time reading the data, not fixing the app. Prefer removing a part to adding one.

- `uploader/parser.mjs` is the only place that understands combat logs. It has no dependencies, because it runs on his PC with plain Node. Its numbers were checked against Warcraft Logs, so run `npm test` after any change.
- Raise `VERSION` in the parser when the summary changes. The uploader then reads every log again by itself. Deploy the site first, because it drops fields it doesn't know.
- Coaching rules are data: `burst`, `spend`, `defensives` and `selfHeal` in `data/specs.json`. Check a rule against real logs before adding it. Two that looked right were wrong: Tempest procs are almost never wasted, and Chain Lightning below 5 stacks is a free cast after Tempest.
- `data/*.json` is shared by the uploader and the site. Seasons, timers, cooldowns and resources live there, never in code.
- One table, `runs`, for Mythic+ and raid. `mode` tells them apart. `rivals` holds the player each key is compared with. `benchmarks` is unused and can go.
- Rival page: one player of the same spec who timed the same key in a similar time (within 12%), with similar item level (within 8) and more damage. `src/lib/rival.ts` finds and reads them. `uploader/coach.mjs` does the counting for both sides, so never count a rival another way. Warcraft Logs can't be reached from a Claude session: after a search, read `rivals.notes` to see how it went.
- Why you died: `review()` in `src/lib/stats.ts` sorts each death, most telling reason first. Melee within 15 seconds of the tank dying is "your tank died first" and is never held against him. Half of his melee deaths when not tanking are that. Which casts can be interrupted is learned from the runs: if any of his groups stopped it in that dungeon, it can be.
- Pull size: `timeline` holds enemies hit and damage every 5 seconds. `pullSize()` in `src/lib/lessons.ts` splits a DPS gap into pull size and play. It is an estimate, tested with a rival who only hit harder (about 97% play) and one who only had bigger pulls (about 80% pulls). DPS goes up about ninefold from 1 enemy to 11, so never judge damage without it.
- Log times start at the 10-second countdown, for your logs and Warcraft Logs alike. The chart in `src/components/timeline.tsx` takes it off for display. Key time is that clock plus death penalties.
- Warcraft Logs tables group and rename abilities. Match by spell ID, not by name.
- Season page: every character together, from `src/lib/season.ts`. Raw timed rates mislead because roles and characters play different key levels, so `fair()` compares with his own average on the same levels, and `findings()` only says what is too big to be luck. Keep it that way: at the same levels his role barely matters for timing, though the raw rates say otherwise. A new season is compared with the same number of days of the last one.
- Pages are server components. State lives in the URL.
- Every page calls `requireLogin()`. The database is reached only from the server, with the secret key.
- Friends page: `runs.party` holds everyone in each group as codes made from their name and character ID with the upload token (`uploader/party.mjs`), so an exact name can be found and nobody else can be read. `src/lib/friends.ts` matches them to the `friends` table. One friend is every row with the same `friend` value. Several `friend` values in the URL mean all of them were in the group. Friends get stats only, no coaching: Benjamin asked for that.
- Never store or send another player's name. The one exception is a character he starred, in `friends`.
- Look: modern SaaS in deep navy. Teal is the app's color and means good, blue is supporting data, amber is late, coral is bad. Class colors only identify a character. Tokens are in `src/app/globals.css`.
