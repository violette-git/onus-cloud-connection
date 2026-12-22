# discord-tick

A tiny Cloudflare Worker that refreshes the live ONUS Discord panels (#now-playing and #trending) every
5 minutes. It POSTs to `https://onus.social/api/discord/tick` with the header `x-onus-tick` set to its
`TICK_SECRET`. It holds no Discord token; the Pages worker does the Discord work.

One file (`worker.js`), no dependencies. Nothing here is deployed by the repo.

## Deploy (owner, once)

1. Pick a long random secret (for example `openssl rand -hex 32`).
2. In Cloudflare Pages (the onus project), add the secret `DISCORD_TICK_SECRET` with that value and redeploy.
3. Make the Worker, from this folder:

   ```
   npx wrangler deploy worker.js --name onus-discord-tick --compatibility-date 2026-12-01 --triggers "*/5 * * * *"
   npx wrangler secret put TICK_SECRET --name onus-discord-tick
   ```

   (Or put the same in a `wrangler.toml`: `name = "onus-discord-tick"`, `main = "worker.js"`,
   `[triggers] crons = ["*/5 * * * *"]`.)

The Pages route runs at most once a minute, answers 404 while `DISCORD_TICK_SECRET` is unset and 401 for a
wrong secret. Each run edits the existing panel messages in place, and skips the edit when nothing changed.

Optional: `TICK_URL` points the Worker at a preview deployment instead of onus.social.
