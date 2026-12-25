# WoW Coach

Personal app for one player. Keep it small: Benjamin wants to spend his time reading the data, not fixing the app. Prefer removing a part to adding one.

- `uploader/parser.mjs` is the only place that understands combat logs. It has no dependencies, because it runs on his PC with plain Node. Its numbers were checked against Warcraft Logs, so run `npm test` after any change.
- Raise `VERSION` in the parser when the summary changes. The uploader then reads every log again by itself. Deploy the site first, because it drops fields it doesn't know.
- Coaching rules are data: `burst`, `spend`, `defensives` and `selfHeal` in `data/specs.json`. Check a rule against real logs before adding it. Two that looked right were wrong: Tempest procs are almost never wasted, and Chain Lightning below 5 stacks is a free cast after Tempest.
- `data/*.json` is shared by the uploader and the site. Seasons, timers, cooldowns and resources live there, never in code.
- One table, `runs`, for Mythic+ and raid. `mode` tells them apart. `benchmarks` is for the Warcraft Logs comparison and is not used yet.
- Pages are server components. State lives in the URL.
- Every page calls `requireLogin()`. The database is reached only from the server, with the secret key.
- Never store or send another player's name.
- Look: modern SaaS in deep navy. Teal is the app's color and means good, blue is supporting data, amber is late, coral is bad. Class colors only identify a character. Tokens are in `src/app/globals.css`.
