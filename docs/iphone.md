# ONUS on iPhone

The iPhone app is the same app as the Android one: the same screens (`src/app`), with the phone's own parts written again
for iPhone in `ios/`. On December 24, 2026 it was built and run on Apple's simulator of an ordinary iPhone, which GitHub
runs for us (see "How it is checked"). It has never been on a real iPhone, and nobody has seen it on iPhone Duo yet.

## Built

Seen working on the simulator: the screens, songs (play, next, moving around) and the radio on two channels (play, pause,
back on the live spot). The rest of this list is written but not seen working yet.

- **The app itself**: project, name, icon, start screen, every way of holding the phone, the ONUS links (`onus://open/...`).
- **The player**: songs with a queue, repeat and moving around in a song; the radio, every channel, in step with everyone else. It goes on with the screen off, shows on the lock screen and in Control Center, and answers headset buttons. The radio has no skip and no moving around there either. A call or pulled-out headphones stop it.
- **iPhone Duo**: made to fill both screens to the edge, and to be told by the phone where the fold is.
- **Signing in** with Google and the others through iPhone's own sign-in window, and back to the app.
- **The privacy file** Apple asks for, as a draft.

## Not built yet on iPhone

- The hosts who talk between songs. The breaks are quiet. In a long quiet break with the screen off, iOS may put the app to sleep; press play and it is back on the live spot.
- ONUS in other apps' Share menu (a song from the Suno app opens in the box for adding songs). It needs a Share extension that puts what came in into a shared app group, and an `OnusShareIn` plugin with the same `take`, `done` and `shared` as Android's; the page's half (`src/native/shareIn.ts`) is ready for it.
- Covers uploaded to ONUS on the lock screen: `RadioStation.swift` still takes only Suno's.
- The heart on the lock screen, push notifications, CarPlay, and song fades on the radio.

## Waits for the $99 a year membership

- **TestFlight**: putting the app on real iPhones for testers, and the App Store itself.
- **Push notifications**: Apple's push key, then the app's half (Android has it, the iPhone part is not written).
- **Sign in with Apple**: the switch in the Apple account and the key for Supabase. The button already shows up by itself once Supabase has the key.
- **CarPlay**: Apple has to approve the app for CarPlay audio first (you ask on their site). Then the car screens have to be written.
- **ONUS links opening the app** (onus.social/songs/... instead of Safari; Android has it). Three parts:
  1. The website's file `public/.well-known/apple-app-site-association` (no ending, sent as JSON, no redirect) with `<team id>.com.spottventures.onus` and the same pages as Android's list in `AndroidManifest.xml`. Leave out what `OnusLink.kt` keeps in the browser, and any address with `access_token` or `code` in it (the file can exclude those by itself).
  2. Associated Domains in the app: `applinks:onus.social` and `applinks:www.onus.social`.
  3. `AppDelegate` hands the link to an `OnusLinks` plugin that says `open` with the path. The page's half (`src/native/onusLinks.ts`) is ready for it.

## Waits for a real iPhone or a Mac

- Sound with the screen locked for an hour, headphone buttons, a phone call in the middle, AirPlay, and a weak signal. The simulator can't show these.
- A full sign-in with Google and the others (the window is built, but the keys are not in Supabase yet).
- How the fold feels on an iPhone Duo in the hand.
- A Mac is not required: GitHub can build and send the app to Apple once the membership is there.

## What Apple may say no to

Rules: https://developer.apple.com/app-store/review/guidelines/

| Rule | What it asks | Where ONUS stands |
|---|---|---|
| 4.2, 4.2.2 | More than "a repackaged website" | The player, the lock screen and the app's own screens help. But the app loads its pages from a web address (`server.url`), which is how a repackaged website looks. **Recommended before sending it in: put the screens inside the app** (build the web app into it) so it opens without the web address, also offline. |
| 4.8 | An app with Google or Facebook sign-in must also offer one that keeps the email private | Sign in with Apple does this. Switch it on together with the others, not later. |
| 1.2 | For anything people post: a filter, reporting with a quick answer, blocking, and contact details | Reporting, bans by the ONUS team and the contact address are there. **Missing: a member can't block another member, and nothing filters what is posted.** Both have to be built before sending it in. |
| 5.1.1(v) | Deleting your account inside the app | Done: Settings, Delete my account. Apple also wants people to listen without an account where that works, and they can. |
| 2.5.4 | Background sound only for real audio | Fine: it is a music player. |
| 5.2 | Rights to the music | Only songs people uploaded with their permission play in the app's player. Expect a question about it, and keep the wording in the Terms ready. |

The privacy file (`ios/App/App/PrivacyInfo.xcprivacy`) is a draft made from the Privacy page. The same answers have to be
typed into App Store Connect. One to decide there: Match my weather sends a rough location straight to Open-Meteo.

## The first steps after joining

1. Join at https://developer.apple.com/programs/enroll/ as an organization, Spott Ventures LLC (it asks for the D-U-N-S number). An organization can take Apple days to check.
2. In the Apple account, under Identifiers, add the app id `com.spottventures.onus` with Push Notifications, Sign in with Apple and Associated Domains switched on.
3. In App Store Connect, add a new app: name ONUS SOCIAL, that app id. The name may be taken, so do this early.
4. In App Store Connect, under Users and Access, Integrations, make a key with the App Manager role. Put it in the GitHub repo's secrets, never in a chat or a file.
5. Ask Claude to add the build that signs the app and sends it to TestFlight with that key.
6. Make the Sign in with Apple key and put it in Supabase with the other sign-in keys.
7. Ask Apple for CarPlay audio: https://developer.apple.com/contact/carplay/
8. Before the App Store: the screens inside the app, blocking, and a filter for what people post.

## How it is checked

`.github/workflows/ios-check.yml` builds the app on one of GitHub's Macs with Xcode 27.1 and nothing signed, opens it on an
ordinary iPhone and on iPhone Duo, and saves pictures and the app's own notes to `refs/onus-shots/ios-<run number>-<phone or duo>`
(`git fetch origin refs/onus-shots/ios-12-duo`). There the pages come from that Mac, not from the internet.

On a Mac: `npm ci`, `npx cap sync ios`, then open `ios/App/App.xcodeproj` in Xcode 27.1 or newer. It has to be 27.1:
an app built with an older one does not fill iPhone Duo's screen (https://developer.apple.com/iphone-duo/prepare/).
