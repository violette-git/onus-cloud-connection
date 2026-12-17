# ONUS

ONUS is a small community for Suno creators.

- **Song requests.** Someone describes a custom song (story, genres, mood, optional budget and deadline). Creators pitch with a message, a price and a Suno sample. The requester picks one, the creator delivers a suno.com link that plays right on the request, and the requester approves it.
- **Collabs.** A creator posts what a track needs (vocals, lyrics, beat or arrangement, cover art, video, mixing or mastering, a feature verse). Others reply with ideas and Suno links. The author closes the post when done.
- **Profiles and messages.** Public profiles with a Suno link, genres, skills and availability badges, plus private 1:1 messages.

ONUS uses only official Suno surfaces: links to suno.com pages and the official `suno.com/embed/<id>` player. It never calls an unofficial API, never scrapes, and never stores or links Suno audio files. ONUS is independent and is not affiliated with Suno.

## Stack

- Vite, React 18, TypeScript (strict)
- Tailwind CSS 3 (hand-written components, no UI kit)
- react-router-dom 6
- @tanstack/react-query 5
- @supabase/supabase-js 2 (Postgres, auth, row-level security, RPCs)
- lucide-react icons
- Fonts: Space Grotesk (display) and Inter (body) from Google Fonts

## Local development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks (tsc --noEmit) then builds to dist/
npm run preview    # serves dist/ at http://localhost:4173
```

### Environment

The Supabase URL and the **publishable** key are safe to ship in the browser and are committed in `.env.development` and `.env.production`:

```
VITE_SUPABASE_URL=https://lskrhgtxospgnjucjtdp.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Never put a secret or service-role key in a `VITE_` variable.

### Screenshots

```bash
npx playwright install chromium     # once
npm run build
npm run screenshots                 # real network: shows error and empty states if Supabase is unreachable
npm run screenshots:mock            # answers Supabase with labeled demo data and a fake signed-in user
```

Screenshots of every route at 1280x800 and 390x844 go to `/mnt/project-files/onus/screenshots/local` (or `local-mocked`). Set `OUT_DIR` to change that. Each run also writes `console-report.json` with console errors and horizontal overflow per page. The demo data lives only in `scripts/screenshots.mjs`; the app never shows fake data.

## Deploy to Cloudflare Pages

1. Create a Pages project connected to this repo (or upload `dist/` with Wrangler).
2. Build command: `npm run build`. Output directory: `dist`. Node 20 or newer.
3. `public/_redirects` contains `/* /index.html 200` so client-side routes like `/requests/<id>` load on refresh.
4. In Supabase Auth settings, set the Site URL to the Pages domain and add `https://<your-domain>/**` to the redirect allow list, so confirmation, magic link and password reset emails return to the app.

## Supabase schema summary

The backend is already live. The app treats it as read-only reference.

| Table | Purpose | Notes |
| --- | --- | --- |
| `profiles` | One per user, created by a trigger on sign-up from `user_metadata.handle` and `display_name` | `handle` is unique (case-insensitive), 3 to 24 of `A-Z a-z 0-9 _` |
| `song_requests` | A request for a custom song | `status`: open, in_progress, delivered, completed, cancelled. `budget_cents` null means open budget |
| `request_pitches` | A creator's pitch on a request | Visible only to the requester and the pitching creator. One per creator per request |
| `deliveries` | A Suno link delivered for a request | Public. A creator can deliver again (new version) |
| `collab_posts` | A call for collaborators | `looking_for` and `genres` are text arrays. `status`: open or closed |
| `collab_replies` | Replies to a collab post | Optional Suno link |
| `messages` | 1:1 messages | Visible only to the two people. `read_at` marks read |
| `reports` | Reports of content or people | Insert only |

RPCs (signed in): `accept_pitch(p_pitch)`, `withdraw_pitch(p_pitch)`, `deliver_song(p_request, p_url, p_note)`, `complete_request(p_request)`, `mark_read(p_other)`.

Row-level security: everything is publicly readable except pitches and messages. People insert as themselves. A requester can edit or cancel their own open request. A collab author can update, close or delete their own post.

## Project layout

```
src/
  auth/         AuthProvider (session + own profile)
  components/   Layout, logo, forms, dialogs, cards, Suno embed, stepper
  hooks/        unread count, debounce, document titles
  lib/          supabase client, types, select strings, formatting, Suno link parsing, errors
  pages/        one file per route
scripts/        screenshots.mjs (Playwright)
public/         favicon, _redirects
```
