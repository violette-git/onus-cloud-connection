# Bringing ONUS back from a backup

This guide has no passwords or codes in it. The one thing only you have is the recovery code you made on
the "ONUS backup key" page.

## What is copied, and where it is

| What | How often | Kept for | Where |
|---|---|---|---|
| The whole database: accounts, songs, posts, likes, messages, rules | Every night, about 3 AM Central | 30 days | Cloudflare, storage bucket `onus-backups`, folder `db/`, locked |
| Song files, covers, profile pictures | Every 6 hours, only what is new | As long as the song is on ONUS, then 30 days | Same bucket, folder `files/` |

A "bucket" is a private folder at Cloudflare. `onus-backups` has no public address.

Not in the copy, on purpose:
- Live sign-in tokens. After a restore everyone signs in again with the same password or button.
- Settings kept outside the database: Supabase sign-in settings (Google, Discord and GitHub keys, the email
  sender) and the Cloudflare site settings. See "Settings to put back" below.

## Which problem do you have?

**1. One thing was deleted by mistake** (a song, a playlist, an account)
Don't restore everything. Ask Claude: "get back X from the backup of (date)". Claude tells you which copy to
open on the backup key page, and puts back only the missing rows.

**2. A song file or picture is missing**
Ask Claude to copy it back from `onus-backups`, folder `files/`. No code needed, these aren't locked.
In there each file has its normal name with `~` and a short tag at the end.

**3. The whole database is broken or gone**
Do the full restore below. Never restore on top of the live database: always into a new, empty one.

## Full restore

You need: your recovery code, a computer, and about an hour. Claude can do steps 1, 4 and 5 with you.

1. **Make an empty Supabase project.** Same region, Postgres 17. Keep its database password in 1Password.
2. **Download the copy.** Cloudflare dashboard, R2, `onus-backups`, folder `db/`. Pick the newest one from before
   the trouble (the date is in the name) and press Download.
3. **Open it.** On the backup key page, type the code, choose the file, press Check. It should say "The copy is
   whole" and show your number of accounts and songs. Then press "Save the opened copy".
   The opened file holds emails and private messages: delete it when you're done.
4. **Load it.** In the new project press Connect, copy the "Session pooler" address, and on the computer run:

       psql "THE ADDRESS" -f onus-2027-01-01T0941Z.sql

   (`psql` is Postgres's own command line tool.) It stops at the first problem and says which line. If it stops,
   delete the project and start again with a fresh one.
5. **Check the counts** against what the backup key page showed.
6. **Put the settings back** (next part), then point the website and app at the new project and publish them.
7. **Delete again what people deleted since the copy.** Anyone who deleted their account after that night is back
   in the restored database. Remove them before you open the site.

Without the page: any OpenPGP program opens a copy too, such as GnuPG. It needs the file
`onus-backup-locked-key.asc` (kept in `onus-backups` and in this folder once your code is made) and your code.

## Settings to put back by hand

- Supabase, Authentication: site address `https://onus.social`, the allowed return addresses, Google, Discord and
  GitHub sign-in, the email sender (Namecheap mailbox), email wording.
- Cloudflare Pages project `onus`, settings by name: CHAT_BRIDGE, DISCORD_ACTIVITY, DISCORD_BOT_TOKEN,
  DISCORD_TICK_SECRET, RADIO_UPLOAD_SECRET, SUNO_C2PA_CHECK.
- The website, the Android app and the timers use the project's address and public key: both change with a new project.

## What this protects against, and what it doesn't

- Protects: a mistake, a bad update, a deleted song or account, Supabase losing or closing the project.
- Song files have their second copy in the same Cloudflare account. If that whole account were lost, both go.
  The database is safe from that, since the live one is at Supabase.
- If you lose the recovery code, the locked copies can't be opened by anyone. Make a new code the same day.
- Up to 24 hours of posts and likes can be missing, because copies are made once a night.

## Is it working?

ONUS admin, Health page, "Backups". Green means last night's copy is there. If a night is missing, a red line shows
on every admin page. The timer is the Cloudflare Worker `onus-backups`; it tries again every hour by itself.
