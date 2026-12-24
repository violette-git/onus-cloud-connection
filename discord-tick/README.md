# discord-tick

A tiny Cloudflare Worker that runs every 5 minutes and:

1. refreshes the live ONUS Discord panels (#now-playing and #trending) and syncs every chat room with Discord: it POSTs to
   `https://onus.social/api/discord/tick` with the header `x-onus-tick` set to its `TICK_SECRET`;
2. sends the Bluesky launch posts whose time has come (the ones with Auto on, on onus.social/admin/posts):
   it POSTs to `https://onus.social/api/social/tick` with the header `x-onus-tick` set to its
   `SOCIAL_TICK_SECRET`.

It holds no Discord token and no Bluesky password; the Pages worker does that work. Either secret can be
left unset and that call is skipped.

One file (`worker.js`), no dependencies. Nothing here is deployed by the repo.

## Deploy (owner, once)

1. Pick a long random secret (for example `openssl rand -hex 32`).
2. In Cloudflare Pages (the onus project), add the secret `DISCORD_TICK_SECRET` with that value and redeploy.
3. Make the Worker, from this folder:

   ```
   npx wrangler deploy worker.js --name onus-discord-tick --compatibility-date 2026-12-01 --triggers "*/5 * * * *"
   npx wrangler secret put TICK_SECRET --name onus-discord-tick
   npx wrangler secret put SOCIAL_TICK_SECRET --name onus-discord-tick
   ```

   (Or put the same in a `wrangler.toml`: `name = "onus-discord-tick"`, `main = "worker.js"`,
   `[triggers] crons = ["*/5 * * * *"]`.)

The Pages route runs at most once a minute, answers 404 while `DISCORD_TICK_SECRET` is unset and 401 for a
wrong secret. Each run edits the existing panel messages in place, and skips the edit when nothing changed.

The social route answers 404 until `BSKY_HANDLE`, `BSKY_APP_PASSWORD` and `SOCIAL_TICK_SECRET` are set in
Pages, 401 for a wrong secret, and 409 until the timer is linked (open onus.social/admin/posts once, signed
in as the owner, after the secret is set). Each run posts at most 3 due posts and never posts one twice.

## Launch posts timer (added Dec 22)

1. Pick another long random secret (`openssl rand -hex 32`), different from `TICK_SECRET`.
2. In Cloudflare Pages (the onus project), add the secret `SOCIAL_TICK_SECRET` with that value and redeploy.
3. `npx wrangler secret put SOCIAL_TICK_SECRET --name onus-discord-tick` and paste the same value, then
   `npx wrangler deploy worker.js --name onus-discord-tick --compatibility-date 2026-12-01 --triggers "*/5 * * * *"`
   so the Worker runs the new code.
4. Open https://onus.social/admin/posts signed in as the owner: "Timer (every 5 minutes)" should say Linked.

Optional: `TICK_URL` and `SOCIAL_TICK_URL` point the Worker at a preview deployment instead of onus.social.
