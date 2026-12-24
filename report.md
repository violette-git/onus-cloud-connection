# App shapes check, run 4

Commit 73b9c8b4 on app-fold-screens.
**172 faults** (2242 counting every size) and 479 warnings. 664 of 2020 looks were clean: 195 screens over 38 shapes, 121s in the slowest part.


How to read this: one line is one thing on one page (or on many pages that share it), with the first size it went wrong at and the other sizes behind it. Sizes are width x height, then the fold or the display setting. Positions are px from the window's top left. `contact/` has every screen side by side (yellow names have faults), `screens/` has the player and the tabs at full size, `folding/` has the folding test. Faults fail the check. Warnings don't.

| Faults | Lines | Pages |
|---|---|---|
| Crashed or did not open | 1 | 1 |
| Error in the console | 1 | 1 |
| Bars: the app does not fill the window | 1 | 182 |
| Scrolls sideways | 57 | 23 |
| Player: a key is out of reach without scrolling | 27 | 8 |
| On the crease | 20 | 5 |
| Button, link or field cut off at the side | 23 | 15 |
| Behind the tabs or the small player at the end of the page | 12 | 12 |
| Text cut off | 23 | 10 |
| Text squeezed into a narrow strip | 7 | 5 |

| Warnings | Lines | Pages |
|---|---|---|
| Smaller than 40 x 40 to press | 457 | 138 |
| Name squeezed to a few letters | 18 | 22 |
| Words wider than their button | 1 | 1 |
| Tab on the crease of a half-folded phone | 3 | 3 |

## Faults

### Crashed or did not open (1)

**Player, song, queue closed again**
- `page` "This page hit a snagSomething on this screen stopped working. Reloadin": The app's frame (.oa-app) is not on the page (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Error in the console (1)

**Player, song, queue closed again**
- `page`: TypeError: n is not a function
    at gg (http://localhost:4173/assets/index-78yBzXEk.js:9:22175)
    at yg (http://localhost:4173/assets/index-78yBzXEk.js:9:23860)
    at u0 (http://localhost:4173/assets/index-78yBzXEk.js:9:41274)
    at http://localhost:4173/assets/index-78yBzXEk.js:9:40177
    at (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Bars: the app does not fill the window (1)

**182 pages: Listen, radio, Listen, radio, up next, Listen, radio, comments, Listen, radio, more, Make sheet and more**
- `div#root > div.oa-app`: The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 656x728, 832x384, 951x669, 656x728-half-vertical, 669x951-half-vertical, 616x816, 656x728-larger, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 656x728-simpler, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 832x384-simpler, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical

### Scrolls sideways (57)

**/challenges**
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover` "Open for entries4 days leftDemo challenge: a first dance songDemo brie": The page is 368 wide in a window of 360: this reaches 363.7 (360x374)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > div.flex.flex-wrap` "Open for entries4 days left": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > h3.mt-3.text-lg` "Demo challenge: a first dance song": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > p.line-clamp-3.text-sm` "Demo brief. A slow, warm song for a first dance at a small wedding. So": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)

**/explore?tab=genres&genre=Soul**
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requestsOpen to collabsSoulLo-fiHouse": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/explore?tab=musicians**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by availability": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by genre": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792

**/explore?tab=musicians&open=collabs**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by availability": The page is 346 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by genre": The page is 346 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**/explore?tab=new**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the tool they were made with": The page is 527 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the artist's own label": The page is 527 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the AI model version that made them": The page is 527 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792

**/explore?tab=new&made_with=treblo**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the tool they were made with": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the artist's own label": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the AI model version that made them": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792

**/explore?tab=new&made=human**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the tool they were made with": The page is 527 wide in a window of 474: this reaches 482 (474x524). Also at 323x792, 360x374
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the artist's own label": The page is 527 wide in a window of 474: this reaches 482 (474x524). Also at 323x792, 360x374
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6` "Filter new songs by the AI model version that made them": The page is 527 wide in a window of 474: this reaches 482 (474x524). Also at 323x792, 360x374

**/lineups/1601**
- `div.grid.gap-6 > div.card.space-y-4 > div.flex.items-center > h3.min-w-0.flex-1` "Take A": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take A": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/lineups/1602**
- `div.grid.gap-6 > div.card.space-y-3 > div.flex.items-center > h3.min-w-0.flex-1` "Take 2: Demo label: brighter": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take 2: Demo label: brighter": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/lineups/1603**
- `div.grid.gap-6 > div.card.space-y-3 > div.flex.items-center > h4.min-w-0.flex-1` "Take 1: Demo label: first try": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take 1": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/me/song-files**
- `div.flex.flex-col > ul.mt-3.grid > li.card.flex > span.inline-flex.items-center` "No file yet": The page is 360 wide in a window of 323: this reaches 347.4 (323x792)

**/radio/station**
- `main#main > div.container-onus.py-12 > section.mt-8 > div.radio-channels.-mx-6` "ONUS Radio LiveEverything sent to ONUS, all day. Shows change by the h": The page is 482 wide in a window of 474: this reaches 482 (474x524). Also at 360x374, 323x792

**/requests**
- `main#main > div.container-onus.py-12 > div.mt-10.flex > div.no-scrollbar.-mx-6` "Filter by genre": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**/requests/102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": The page is 357 wide in a window of 323: this reaches 357.2 (323x792)

**/requests/103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": The page is 357 wide in a window of 323: this reaches 357.2 (323x792)

**/songs/701/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "Answer it in Waiting for you, above.": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": The page is 651 wide in a window of 323: this reaches 352.4 (323x792)

**/songs/701/family?add=1**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "Answer it in Waiting for you, above.": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": The page is 651 wide in a window of 323: this reaches 352.4 (323x792)

**/songs/702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "this song is a remix of Demo song: Porch Light. Only the two creators ": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "Confirm linkDecline": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792

**/u/demo_you?tab=collaborators**
- `ul.grid.gap-4 > div.card.flex > div.mt-3.text-sm > span.block.text-xs` "Last time Dec 24": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div#profile-panel > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/followers**
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requestsOpen to collabsSoulLo-fiHouse": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/following**
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requestsOpen to collabsSoulLo-fiHouse": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/vault**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**/vault?kind=stray_ad_lib**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**6 pages: /u/demo_you/followers, /u/demo_you/following, /u/demo_you?tab=collaborators, /explore?tab=musicians&open=collabs, /explore?tab=musicians and more**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "Following": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "Follow": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

### Player: a key is out of reach without scrolling (27)

**6 pages: Listen, radio, /radio, /player, radio, /, /player and more**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,406.3 to 65,457.1, outside the window of 360 x 374 until someone scrolls (360x374-larger). Also at 360x374, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,406.3 to 123,457.1, outside the window of 360 x 374 until someone scrolls (360x374-larger). Also at 360x374, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,402.7 to 228,460.7, outside the window of 360 x 374 until someone scrolls (360x374-larger). Also at 360x374, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,406.3 to 293,457.1, outside the window of 360 x 374 until someone scrolls (360x374-larger). Also at 360x374, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,406.3 to 351,457.1, outside the window of 360 x 374 until someone scrolls (360x374-larger). Also at 360x374, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Like, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384

**Listen, song on**
- `div.oa-keys.oa-slim > button.oa-go` "Pause": It sits at 132,347.8 to 228,405.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Liked, 1 like": It sits at 12.8,405.8 to 68.8,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Comments on this song, 0": It sits at 82.4,405.8 to 138.4,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Queue": It sits at 152,405.8 to 208,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Add to a playlist": It sits at 221.6,405.8 to 277.6,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "More": It sits at 291.2,405.8 to 347.2,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-run > input` "Move through the song": It sits at 57.5,307.8 to 302.5,351.8, under div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Shuffle": It sits at 9,351.8 to 65,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Previous song": It sits at 67,351.8 to 123,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Next song": It sits at 237,351.8 to 293,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Repeat is off": It sits at 295,351.8 to 351,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler

**Player, song**
- `div.oa-keys.oa-slim > button.oa-key` "Shuffle": It sits at 9,351.8 to 65,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Previous song": It sits at 67,351.8 to 123,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-go` "Pause": It sits at 132,347.8 to 228,405.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Next song": It sits at 237,351.8 to 293,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys.oa-slim > button.oa-key` "Repeat is off": It sits at 295,351.8 to 351,401.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Liked, 1 like": It sits at 12.8,405.8 to 68.8,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Comments on this song, 0": It sits at 82.4,405.8 to 138.4,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Queue": It sits at 152,405.8 to 208,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Add to a playlist": It sits at 221.6,405.8 to 277.6,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "More": It sits at 291.2,405.8 to 347.2,455.8, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler

### On the crease (20)

**/player, radio**
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,520 to 428.6,562, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,644 to 376,714, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**/radio**
- `span.oa-seg > button` "Radio": It sits at 281.5,10 to 348.6,54, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,454 to 428.6,496, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,578 to 376,648, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, radio**
- `span.oa-seg > button` "Radio": It sits at 281.5,10 to 348.6,54, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,454 to 428.6,496, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,578 to 376,648, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, song on**
- `span.oa-seg > button` "Radio": It sits at 281.5,10 to 348.6,54, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,400 to 428.6,442, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-run > input` "Move through the song": It sits at 105.5,480 to 550.5,524, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys.oa-slim > button.oa-go` "Pause": It sits at 280,524 to 376,594, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-acts > button.oa-key` "Queue": It sits at 300,598 to 356,654, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song**
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,466 to 428.6,508, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-run > input` "Move through the song": It sits at 105.5,546 to 550.5,590, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys.oa-slim > button.oa-go` "Pause": It sits at 280,590 to 376,660, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-acts > button.oa-key` "Queue": It sits at 300,664 to 356,720, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

### Button, link or field cut off at the side (23)

**/challenges**
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": It sits at 37,1160.2 to 342.7,1180.2, and the window is 323 wide (323x792)

**/explore?tab=musicians**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo You": It sits at 85,1137.4 to 328.9,1163.4, and the window is 323 wide (323x792)

**/explore?tab=musicians&open=collabs**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo You": It sits at 85,1011.4 to 328.9,1037.4, and the window is 323 wide (323x792)

**/lineups/1601**
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take A (loads the Suno player)": It sits at 34,865.7 to 381.1,953.7, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,964.7 to 365.1,984.7, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take B (loads the Suno player)": It sits at 34,1186.7 to 381.1,1274.7, and the window is 360 wide (360x374). Also at 323x792

**/lineups/1602**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 2: Demo label: brighter (loads the Suno player)": It sits at 34,1434.5 to 381.1,1522.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,1533.5 to 365.1,1553.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 3 (loads the Suno player)": It sits at 34,1683.5 to 381.1,1771.5, and the window is 360 wide (360x374). Also at 323x792

**/lineups/1603**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 1 (loads the Suno player)": It sits at 34,898.5 to 381.1,986.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,997.5 to 365.1,1017.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 2 (loads the Suno player)": It sits at 34,1147.5 to 381.1,1235.5, and the window is 360 wide (360x374). Also at 323x792

**/requests/102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": It sits at 279.5,270.8 to 357.2,302.8, and the window is 323 wide (323x792)

**/requests/103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": It sits at 279.5,355.6 to 357.2,387.6, and the window is 323 wide (323x792)

**/songs/701/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,1303 to 952.3,1329, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,1723 to 506.6,1738, and the window is 360 wide (360x374). Also at 474x524, 323x792

**/songs/701/family?add=1**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,2174 to 952.3,2200, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,2762 to 506.6,2777, and the window is 360 wide (360x374). Also at 474x524, 323x792

**/songs/702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,815 to 952.3,841, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,1183 to 506.6,1198, and the window is 360 wide (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song: Porch Light": It sits at 33,1183 to 623.5,1218, and the window is 360 wide (360x374). Also at 474x524, 323x792

**6 pages: /u/demo_you/followers, /u/demo_you/following, /u/demo_you?tab=collaborators, /explore?tab=musicians&open=collabs, /explore?tab=musicians and more**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "Following": It sits at 198.3,263 to 328.9,299, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "Follow": It sits at 224.7,453 to 328.9,489, and the window is 323 wide (323x792)

### Behind the tabs or the small player at the end of the page (12)

**11 pages: Listen, radio, /radio, /radio?ch=human, /radio?ch=picks, /radio?ch=nope and more**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,274.3 to 65,325.1, behind div.oa-foot > nav.oa-tabs (360x374-larger). Also at 360x374, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,274.3 to 123,325.1, behind div.oa-foot > nav.oa-tabs (360x374-larger). Also at 360x374, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,270.7 to 228,328.7, behind div.oa-foot > nav.oa-tabs (360x374-larger). Also at 360x374, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,274.3 to 293,325.1, behind div.oa-foot > nav.oa-tabs (360x374-larger). Also at 360x374, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,274.3 to 351,325.1, behind div.oa-foot > nav.oa-tabs (360x374-larger). Also at 360x374, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Like, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 10": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

**Listen, song on**
- `div.oa-acts > button.oa-key` "Liked, 1 like": At the end of the page it sits at 12.8,273.8 to 68.8,323.8, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 82.4,273.8 to 138.4,323.8, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Queue": At the end of the page it sits at 152,273.8 to 208,323.8, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "Add to a playlist": At the end of the page it sits at 221.6,273.8 to 277.6,323.8, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-acts > button.oa-key` "More": At the end of the page it sits at 291.2,273.8 to 347.2,323.8, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

### Text cut off (23)

**/challenges**
- `ul.grid.gap-4 > li.card.card-hover > p.mt-3.flex > span` "Tue, Dec 22, 1:12 AM to Tue, Dec 29, 1:12 AM Central": Text at 57,1101.2 to 339.5,1115.2 runs off the window (323 wide) (323x792)

**/lineups/1601**
- `div.grid.gap-6 > div.card.space-y-4 > div.flex.items-center > span.inline-flex.items-center` "Your saved vote": Text at 265.1,1133.7 to 373.1,1149.7 runs off the window (360 wide) (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,952.2 to 347.1,967.2 runs off the window (323 wide) (323x792)

**/lineups/1602**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,1605.8 to 347.1,1620.8 runs off the window (323 wide) (323x792)

**/lineups/1603**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,1009.8 to 347.1,1024.8 runs off the window (323 wide) (323x792)

**/me/song-files**
- `div.flex.flex-col > ul.mt-3.grid > li.card.flex > span.inline-flex.items-center` "No file yet": Text at 259.2,759.2 to 338.4,775.2 runs off the window (323 wide) (323x792)

**/requests/102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": Text at 309.5,279.8 to 347.2,293.8 runs off the window (323 wide) (323x792)

**/requests/103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": Text at 309.5,364.6 to 347.2,378.6 runs off the window (323 wide) (323x792)

**/songs/701/family**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,1446 to 625.3,1462 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": Text at 356.3,1507 to 618.9,1522 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,1723 to 506.6,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,1723 to 582.4,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": Text at 585.3,1723 to 608.3,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

**/songs/701/family?add=1**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,2485 to 625.3,2501 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": Text at 356.3,2546 to 618.9,2561 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,2762 to 506.6,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,2762 to 582.4,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": Text at 585.3,2762 to 608.3,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

**/songs/702/family**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,886 to 625.3,902 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "this song is a remix of Demo song: Porch Light. Only the two creators ": Text at 325,947 to 587.7,962 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,1183 to 506.6,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,1183 to 582.4,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song: Porch Light": Text at 585.3,1183 to 623.5,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

### Text squeezed into a narrow strip (7)

**/collabs**
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > h1.font-extrabold` "Find collaborators": 2 words over 7 lines, 47.4 px wide (752x835). Also at 656x728, 832x384, 951x669
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > p.mt-4.max-w-2xl` "Looking-for posts: people say which roles their song needs. Filter by ": 33 words over 33 lines, 61.9 px wide (752x835). Also at 656x728, 832x384, 951x669

**/collabs?role=mixer**
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > h1.font-extrabold` "Find collaborators": 2 words over 7 lines, 47.4 px wide (752x835). Also at 656x728, 832x384, 951x669
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > p.mt-4.max-w-2xl` "Looking-for posts: people say which roles their song needs. Filter by ": 33 words over 33 lines, 61.9 px wide (752x835). Also at 656x728, 832x384, 951x669

**/find**
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > h1.font-extrabold` "Find collaborators": 2 words over 4 lines, 92 px wide (752x835). Also at 656x728, 832x384, 951x669

**/find?role=vocalist&available=1**
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > h1.font-extrabold` "Find collaborators": 2 words over 4 lines, 92 px wide (752x835). Also at 656x728, 832x384, 951x669

**/requests**
- `div.container-onus.py-12 > div.flex.flex-col > div.min-w-0 > h1.font-extrabold` "Songs people want made": 4 words over 8 lines, 55.5 px wide (832x384). Also at 656x728, 752x835, 951x669

## Warnings

### Smaller than 40 x 40 to press (457)

**/challenges**
- `section.card.space-y-4 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "Draft from top request": 232.5 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.divide-y.divide-ink-600 > li.flex.flex-col > div.min-w-0 > a.block.truncate` "Demo challenge: draft for next week": 282.5 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.space-y-4 > ul.divide-y.divide-ink-600 > li.flex.flex-col > button.inline-flex.select-none` "Open it": 79.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": 214 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/challenges/3101**
- `div.container-onus.py-10 > header.mt-6 > p.mt-2.text-sm > a.link` "From the request: Demo request: first dance song": 305.7 x 15 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DCDemo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "On shortlist": 148.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Paper Boats": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/challenges/3102**
- `ol.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DYDemo You · @demo_you": 182.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ol.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Porch Light": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DLDemo Listener · @demo_listener": 245.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song with a deliberately long title to test how rows truncate on ": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/chat**
- `section.card.mt-10 > ul.mt-4.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "Save": 59.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/chat/collabs**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Listener": 107.1 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.chat-actions.-mx-2 > button.btn-quiet` "Reply": 71.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/chat/general**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Creator": 102.6 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.chat-actions.-mx-2 > button.btn-quiet` "Reply": 71.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/collabs**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Open": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs?role=mixer**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Open": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.container-onus.py-12 > div.mt-10.flex > div.flex.flex-col > button.inline-flex.select-none` "Save this search": 176.6 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/401**
- `div.min-w-0.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `ul.space-y-3 > li.rounded-card.border > div.flex.items-start > a.min-w-0.rounded-md` "DYDemo You · 6m ago": 168.8 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `li.rounded-card.border > div.flex.items-start > div.flex.shrink-0 > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/403**
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song this is about": 185.3 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/403/edit**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Vocalist": 108.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `form.card.mt-10 > div.space-y-3 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `form.card.mt-10 > div.mt-1.flex > label.inline-flex.min-h-9 > input.accent-current` ":r4:": 109.4 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.container-onus.py-12 > div.mx-auto.max-w-2xl > form.card.mt-10 > button.link.text-sm` "More details (quick tags, a Suno link)": 226 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/404**
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Vocalist": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `form.card.mt-10 > div.space-y-3 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `form.card.mt-10 > div.mt-1.flex > label.inline-flex.min-h-9 > input.accent-current` ":r4:": 109.4 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.container-onus.py-12 > div.mx-auto.max-w-2xl > form.card.mt-10 > button.link.text-sm` "More details (quick tags, a Suno link)": 226 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/curators**
- `div.container-onus.py-12 > div.flex.flex-col > div.flex.shrink-0 > a.inline-flex.select-none` "Curator Picks radio": 205 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-10 > section.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "Stop curating": 132.2 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.space-y-4 > article.card.space-y-4 > div.flex.flex-wrap > a.rounded-md` "DCDemo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `h3#queue-song-h > a` "Demo song: Night Bus Home": 240 x 22 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-3 > li.card.p-4 > div.flex.flex-wrap > a.min-w-0.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/detective/1801**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > section.card.space-y-4 > div.flex.flex-wrap > button.inline-flex.min-h-8` "pop": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/1802**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.space-y-8 > section.card.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "Share flyer": 141 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/1803**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/new**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "One of my songs": 163 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/explore?tab=genres**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/explore?tab=genres&genre=Pop**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi5 uses": 78.2 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.space-y-8 > div.space-y-10 > div.flex.flex-wrap > button.inline-flex.select-none` "Follow genre": 154.7 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/explore?tab=genres&genre=Soul**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-8 > div.space-y-10 > div.flex.flex-wrap > button.inline-flex.select-none` "Following genre": 181 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/explore?tab=musicians**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Open to collabs": 143 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/explore?tab=musicians&open=collabs**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Open to collabs": 163 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/explore?tab=new**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 108.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/explore?tab=new&made_with=treblo**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 88.4 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/explore?tab=new&made=human**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 108.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/explore?tab=trending**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 408 x 20 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/feed**
- `div.grid.gap-8 > div.min-w-0 > div.flex.flex-wrap > a.inline-flex.select-none` "Add a song": 133.4 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.flex.items-center` "See all trending songs": 68.1 x 28 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.text-sm.font-medium` "See this week's challenge": 161.6 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 234 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0.flex-1 > div.mt-3.flex > div.flex.items-center > button.inline-flex.select-none` "Attach a song": 131.2 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 9 more (report.json)

**/find**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 127.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "Save this search": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/find?role=vocalist&available=1**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 147.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "Save this search": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/forum/1301**
- `div.mx-auto.max-w-3xl > article.mt-6 > div.flex.flex-wrap > a` "Prompts": 68.4 x 27 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-6 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 101.3 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5 > a.group.mt-2` "Suno v4.5+AIDemo song: Night Bus HomeMade with Suno v4.5+The artist's ": 341.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5.flex > button.btn-quiet` "Report topic": 107.7 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ol.space-y-3 > li.rounded-card.border > div.flex.items-start > a.flex.min-w-0` "DYDemo You · 1h ago": 158.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 2 more (report.json)

**/forum/new**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "General": 100.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/guess**
- `section.card.p-5 > li.flex.items-center > span.min-w-0.truncate > a.link` "Demo Listener": 90.7 x 15 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/help**
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "1. What ONUS is": 103.9 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border > div.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/inbox/demo_creator**
- `div.mx-auto.flex > div.card.mt-4 > header.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/lineups/1601**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/1602**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `section.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/1603**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/make**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See prompt recipes": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/me/song-files**
- `ul.mt-3.grid > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Treblo Tidewater": 278.8 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/notifications**
- `div.mx-auto.max-w-2xl > div.flex.flex-col > div.flex.shrink-0 > button.inline-flex.select-none` "Mark all read": 157.4 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/play**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Tune in": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/playlists/1101**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "Play": 82.1 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/playlists/1102**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "Copy link": 121.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/posts/801**
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 189.4 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > div.mt-4 > a.group.mt-2` "Suno v4.5+AIDemo song: Night Bus HomeMade with Suno v4.5+The artist's ": 341.5 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.btn-quiet.ml-auto` "Report": 77.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.card.mt-4 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "Comment": 93.9 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 3 more (report.json)

**/radio/station**
- `section.mt-10.grid > div.min-w-0 > p.mt-2.font-mono > a.link.text-fg-soft` "@demo_creator": 109.2 x 18 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.min-w-0 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.mt-5.flex > div.w-full.max-w-xs > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `section.mt-10.grid > div.min-w-0 > div.mt-5.flex > button.btn-quiet` "Report this song": 130.5 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/recipes**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Newest": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Paper lanterns": 184.9 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?q=zzzzqq**
- `div.container-onus.py-12 > div.mt-10.flex > div.relative.w-full > button.absolute.inline-flex` "Clear search": 28 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Newest": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=mine**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Newest": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=used**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Newest": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes/3101**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "Copy link": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 236.2 x 27.6 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Like, 0 likes": 51.8 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/recipes/3101?edit=1**
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 100.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/recipes/3102**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > p.mt-3.flex > a.link` "Demo recipe: Porch light soul": 181.1 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "Copy link": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section.card.p-5 > ul.space-y-3.text-sm > details.mt-1 > summary.btn-quiet.cursor-pointer` "Show both prompts": 127.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 1 more (report.json)

**/recipes/3103**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DLDemo Listener": 142.1 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "Copy link": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section#recipe-songs > div.mb-3.flex > button.btn-quiet` "I made a song from this": 166.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/recipes/new**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/recipes/new?song=701**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/relays**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: porch swing": 160.5 x 17 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/relays?status=finished**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: train window": 163.9 x 17 to press (474x524). Also at 323x792, 360x374

**/relays?status=revealed**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: rooftop garden": 177.6 x 17 to press (474x524). Also at 323x792, 360x374

**/relays/3201**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 88.7 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "Leave relay": 113.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "Copy link to invite players": 253.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/relays/3202**
- `section.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo Creator": 75.2 x 16 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 10.1 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "Copy link to invite players": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/relays/3203**
- `div.grid.gap-3 > div.rounded-lg.border > div.flex.items-center > button.btn-quiet` "Copy style": 69.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > section.card.space-y-5 > summary.btn-quiet.cursor-pointer` "See who wrote each piece": 162.5 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 10.1 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "Copy link to invite players": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/relays/3204**
- `section.card.p-5 > ol.mt-3.space-y-2 > li.flex.flex-wrap > button.btn-quiet.btn-quiet-danger` "Take out Demo Listener": 86.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "Remove relay": 152.5 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "Copy link to invite players": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": 10.1 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 656x728, 752x835

**/relays/new**
- `form.card.mt-10 > ol.space-y-2 > li.flex.flex-wrap > select.input.h-9` "Style tagLyric lineSection tag": 154 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 1 down": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > form.card.mt-10 > div.mt-3.flex > button.inline-flex.select-none` "Add a piece": 134.7 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/requests**
- `main#main > div.container-onus.py-12 > section.card.flex > a.inline-flex.shrink-0` "Enter or listen": 110.5 x 20 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Open": 62.3 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-12 > div.mt-10.flex > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All genres": 124 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/requests/101**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DYDemo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "Share flyer": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "Edit goal or last day": 212 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > div.mt-6.border-t > div.mt-4.flex > button.inline-flex.select-none` "Change my backing": 195.7 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 4 more (report.json)

**/requests/102**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DLDemo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "Message": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "Share flyer": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `main#main > div.container-onus.py-10 > div.flex.items-start > a.shrink-0.font-semibold` "Open the challenge": 124.1 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/requests/103**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DLDemo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "Message": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "Share flyer": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > div.mt-6.border-t > div.mt-4.flex > button.inline-flex.select-none` "Change my backing": 195.7 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/requests/104**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DYDemo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "Share flyer": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-4.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > div.mt-4.space-y-3 > div.flex.flex-wrap > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 3 more (report.json)

**/requests/new**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/reset**
- `div.card.mx-auto > form.mt-7.space-y-5 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/rooms/4101**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DCDemo CreatorVocalist · 5h ago · 1:01": 159.1 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A link": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.p-5 > ul.mt-3.space-y-2 > li.flex.items-center > a.flex.min-w-0` "DCDemo CreatorVocalist": 128.7 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-3.space-y-2 > li.flex.items-center > span.flex.shrink-0 > a.text-xs.text-fg-subtle` "From a room": 67.8 x 16 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/rooms/4102**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DYDemo YouProducer · 1h ago": 133.4 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A link": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song: Demo song: Night Bus Home": 296.1 x 20 to press (656x728). Also at 474x524, 752x835, 832x384, 951x669

**/rooms/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/seals**
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "Copy private link": 179.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > a.inline-flex.select-none` "Edit": 81.2 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.mt-4 > li.rounded-card.border > div.mt-2.flex > button.inline-flex.select-none` "Hide from my profile": 182.6 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/settings**
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 77.8 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `form.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 49.5 x 27 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `div.mt-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 49.5 x 27 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `div.mt-8 > section.card.space-y-6 > div.mt-1.flex > button.inline-flex.min-h-8` "Vocalist": 99.1 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `div.mt-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Guitar": 81.6 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- and 9 more (report.json)

**/songs/701**
- `div.min-w-0.flex-1 > div.rounded-md.border > div.mt-2.flex > button.inline-flex.items-center` "AI": 37.6 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > p.flex.flex-wrap > a.link.font-medium` "@demo_creator": 101.9 x 15 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.min-w-0.space-y-8 > div.space-y-4 > section.rounded-card.border > button.inline-flex.select-none` "Set up weather takes": 213 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "love, 2. Add yours": 58.4 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 45 more (report.json)

**/songs/701/family**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DYDemo You": 84.8 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/701/family?add=1**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DYDemo You": 84.8 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/702**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 58.4 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `li#accident-00000000-0000-4000-8000-000000001702 > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove the moment at 2:25": 87.8 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > aside.min-w-0.space-y-4 > p.inline-flex.items-center > a.link` "Fooled 39% of 23 listeners in ONUS Guess": 288 x 16 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/songs/702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DCDemo Creator": 105.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 209.1 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/703**
- `section.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `section.space-y-3 > div.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "Match my weather": 189.5 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/songs/705**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > ul.mt-4.flex > a.flex.items-center` "DLDemo Listener": 142.1 x 34 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/songs/706**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Treblo": 114.5 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0.space-y-8 > div.space-y-4 > section.rounded-card.border > button.inline-flex.select-none` "Set up weather takes": 213 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > a.inline-flex.select-none` "Seal this song": 161.3 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `form.mt-3.flex > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":ra:": 78.4 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 9 more (report.json)

**/songs/707**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Udio": 104.6 x 20 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/songs/709**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on SoundCloud": 154.3 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/songs/new**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/songs/new?tool=eleven_music**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/songs/new?tool=human**
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/songs/new?tool=treblo**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/songs/new?tool=udio**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/u/demo_creator**
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.inline-flex.items-center` "Block": 48.3 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 34.3 x 27.6 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=collaborators**
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.inline-flex.items-center` "Block": 48.3 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 34.3 x 27.6 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=credits**
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.inline-flex.items-center` "Block": 48.3 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 208.4 x 27.6 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div#profile-panel > ul.divide-y.divide-ink-600 > li.flex.flex-wrap > a.text-sm.text-fg-subtle` "From a room": 79.1 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/u/demo_creator?tab=delivered**
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.inline-flex.items-center` "Block": 48.3 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 34.3 x 27.6 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.grid.gap-6 > div.min-w-0 > div.flex.items-center > a.min-w-0.truncate` "Demo request: delivered example": 210.9 x 20 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 1 more (report.json)

**/u/demo_newcomer?tab=collaborators**
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.inline-flex.items-center` "Block": 48.3 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.mt-5.flex > span.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > div.mb-5.flex > a.inline-flex.select-none` "Add song": 121.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > section.card.mt-8 > div.flex.items-start > button.inline-flex.h-9` "Hide this card": 36 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-5.space-y-4 > li.border-t.border-ink-600 > div.mt-2.flex > button.inline-flex.min-h-8` "AI": 41.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=collaborators**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=playlists**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > div.mb-5.flex > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=posts**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo You": 155 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mx-auto.max-w-2xl > article.card.p-4 > footer.mt-4.flex > button.inline-flex.items-center` "Like, 0 likes": 51.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mx-auto.max-w-2xl > article.card.p-4 > footer.mt-4.flex > a.rounded-md.py-1` "Comments, 0": 41.8 x 34.6 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=videos**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > div.mb-5.flex > button.inline-flex.select-none` "Add video": 123.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > ul.grid.gap-6 > li.min-w-0 > button.btn-quiet.btn-quiet-danger` "Remove video": 118.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you/followers**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you/following**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/vault**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 116.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > button.inline-flex.min-h-8` "Me too · 1, you said you heard it too. Press to undo.": 124 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/vault?kind=stray_ad_lib**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 96.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**10 pages: /u/demo_creator?tab=credits, /u/demo_you, /u/demo_you?tab=collaborators, /u/demo_you?tab=posts, /u/demo_creator?tab=collaborators and more**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "Following": 130.5 x 36 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "Message": 114.5 x 36 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > button.inline-flex.items-center` "4 songs": 50 x 28 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669

**11 pages: Listen, radio, comments, Player, song, comments, /songs/703, /radio/station, /songs/706 and more**
- `div.card.mt-3 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "Comment": 93.9 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 951x669, 360x374-simpler, 466x678, 416x657, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**11 pages: Listen, radio, more, Player, song, more, /songs/703, /radio/station, /songs/706 and more**
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 31.5 x 31.5 to press (360x374-larger). Also at 752x835, 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 951x669, 360x374-simpler, 466x678, 416x657, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical

**15 pages: Listen, radio, /radio, /player, radio, Player, song, Listen, song on and more**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (752x835). Also at 384x832, 360x374-larger, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 656x728, 832x384, 951x669, 466x678, 416x657, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 616x816, 656x728-larger, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 656x728-simpler, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 832x384-simpler, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 314.3 x 37 to press (384x832). Also at 360x374-larger, 360x374, 360x840-half-horizontal, 323x792, 474x524, 832x384, 951x669, 466x678, 416x657, 360x374-simpler, 678x466, 816x616, 360x840, 951x669-half-horizontal, 832x384-larger, 951x669-half-vertical, 832x384-simpler, 728x656, 951x669-flat-vertical

**6 pages: /rooms/4101, /rooms/4102, /songs/701/family, /songs/701/family?add=1, /notifications and more**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "Archive": 84.2 x 36 to press (656x728). Also at 832x384, 951x669, 360x374, 752x835, 474x524, 323x792

**6 pages: /songs/703, /songs/709, /songs/707, /songs/708, /songs/705 and more**
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.btn-quiet.ml-auto` "Report": 77.6 x 32 to press (323x792). Also at 474x524, 951x669, 752x835, 360x374, 656x728, 832x384

**6 pages: /songs/706, /songs/709, /songs/707, /songs/708, /songs/701 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Treblo, open on Treblo": 127.5 x 26 to press (360x374). Also at 474x524, 951x669, 323x792, 752x835, 832x384, 656x728

**7 pages: /songs/703, /songs/706, /songs/709, /songs/707, /songs/708 and more**
- `div.mt-6.grid > aside.min-w-0.space-y-4 > section.card.p-5 > a.inline-flex.select-none` "Request a song": 143.2 x 36 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728

**7 pages: /u/demo_you, /u/demo_you?tab=collaborators, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /songs/701 and more**
- `li.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "YouTube": 73.6 x 20 to press (832x384). Also at 951x669, 656x728, 752x835, 323x792, 360x374, 474x524

**8 pages: /detective, /detective?status=revealed, /lineups, /lineups?status=closed, /relays and more**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "Open cases": 107.1 x 36 to press (323x792). Also at 360x374, 474x524, 656x728, 951x669, 752x835, 832x384

**8 pages: /explore?tab=musicians, /explore?tab=genres&genre=Soul, /explore?tab=genres&genre=Pop, /u/demo_you?tab=collaborators, /u/demo_creator?tab=collaborators and more**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Newcomer": 127.7 x 26 to press (360x374). Also at 474x524, 832x384, 656x728, 951x669, 752x835, 323x792
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "Follow": 104.2 x 36 to press (360x374). Also at 474x524, 832x384, 656x728, 951x669, 752x835, 323x792

**8 pages: /songs/703, /songs/706, /songs/709, /songs/707, /songs/708 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "Add to playlist": 166.3 x 36 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728
- `div.min-w-0.space-y-8 > section.card.p-5 > div.flex.flex-wrap > a.link.text-sm` "See the whole family tree": 153.9 x 20 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728
- `section#happy-accidents > div.flex.flex-wrap > button.inline-flex.select-none` "Mark a moment": 164.8 x 36 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728
- `div.mt-6.grid > aside.min-w-0.space-y-4 > section.card.p-4 > a.mt-1.block` "See all songs": 257 x 36 to press (323x792). Also at 360x374, 474x524, 951x669, 752x835, 832x384, 656x728

**9 pages: /u/demo_creator?tab=credits, /u/demo_you, /u/demo_you?tab=collaborators, /u/demo_you?tab=posts, /u/demo_creator?tab=collaborators and more**
- `section.card.relative > div.relative.px-5 > ul.flex.flex-wrap > a.inline-flex.items-center` "2nd place: Demo challenge: a road trip singalong": 94.6 x 28 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669
- `div.container-onus.py-8 > div.mt-8 > div.mb-3.flex > a.min-w-0.truncate` "Demo song: Paper Boats": 188.5 x 28 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669
- `div.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 832x384, 360x374, 752x835, 474x524, 323x792, 951x669

**Library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 360x374-simpler, 416x657, 466x678, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 951x669, 692x717, 656x728, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Library, song on**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, radio, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 52.8 x 31.5 to press (360x374-larger). Also at 752x835, 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 360x374-simpler, 466x678, 416x657, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 146.8 x 32 to press (360x374-larger). Also at 752x835, 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 360x374-simpler, 466x678, 416x657, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 360x374-simpler, 466x678, 416x657, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 656x728-simpler, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 669x951-flat-vertical, 656x728-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 130.5 x 32 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 669x951-flat-vertical, 656x728-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 669x951-flat-vertical, 656x728-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song, queue**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Signed out: /auth**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (474x524). Also at 951x669, 323x792, 360x374, 656x728, 752x835, 832x384

**Signed out: /auth?mode=signup**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (474x524). Also at 951x669, 323x792, 360x374, 656x728, 752x835, 832x384

**Signed out: /my-songs**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (474x524). Also at 951x669, 323x792, 360x374, 656x728, 752x835, 832x384

**Trending, song on**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 318 x 20 to press (384x832). Also at 360x374, 752x835, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Name squeezed to a few letters (18)

**/radio/station**
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Porch Light": Only 30 px wide, so nearly all of it is dots (360x374). Also at 323x792

**/recipes/3101**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (951x669). Also at 832x384

**/relays/3201**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 3 px wide, so nearly all of it is dots (323x792). Also at 360x374

**/relays/3202**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": Only 10 px wide, so nearly all of it is dots (360x374)

**/relays/3203**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 10 px wide, so nearly all of it is dots (360x374)

**/relays/3204**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": Only 10 px wide, so nearly all of it is dots (360x374). Also at 474x524

**/settings**
- `ol.space-y-2 > li.flex.items-center > span.min-w-0.flex-1 > span.block.truncate` "Demo song: Porch Light": Only 16 px wide, so nearly all of it is dots (360x374-larger). Also at 323x792

**/u/demo_creator**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=collaborators**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=credits**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=delivered**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**6 pages: /u/demo_you?tab=collaborators, /explore?tab=musicians&open=collabs, /u/demo_you/followers, /u/demo_you/following, /explore?tab=musicians and more**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

**Community, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

**Explore, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

**Library, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

**Trending, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

**You, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

### Words wider than their button (1)

**/guess**
- `section.card.space-y-7 > div.grid.grid-cols-2 > button.flex.flex-col > span.flex.items-center` "AI+Human": The words are 103 wide in a button of 106.5 (951x669). Also at 656x728, 752x835, 832x384

### Tab on the crease of a half-folded phone (3)

**/radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Listen, radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Listen, song on**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

## Folding test: 36 of 36 held

- (fold): list, open 656x728: the page did not load again
- (fold): list, open 656x728: the same <audio> went from 1.0 to 1.7 s
- (fold): list, open 656x728: "Demo song: Number 19" is 59 px from the window's top
- (fold): list, closed again 360x840: the page did not load again
- (fold): list, closed again 360x840: the same <audio> went from 2.2 to 2.9 s
- (fold): list, closed again 360x840: "Demo song: Number 19" is 52 px from the window's top
- (fold): list, on its side 840x360: the page did not load again
- (fold): list, on its side 840x360: the same <audio> went from 3.4 to 4.1 s
- (fold): list, on its side 840x360: "Demo song: Number 19" is 59 px from the window's top
- (fold): comment, open 656x728: the page did not load again
- (fold): comment, open 656x728: the same <audio> went from 5.8 to 6.5 s
- (fold): comment, open 656x728: the half-typed comment is still there
- (fold): comment, closed again 360x840: the page did not load again
- (fold): comment, closed again 360x840: the same <audio> went from 7.1 to 7.8 s
- (fold): comment, closed again 360x840: the half-typed comment is still there
- (fold): comment, on its side 840x360: the page did not load again
- (fold): comment, on its side 840x360: the same <audio> went from 8.2 to 8.9 s
- (fold): comment, on its side 840x360: the half-typed comment is still there
- (flip): list, outside screen 474x524: the page did not load again
- (flip): list, outside screen 474x524: the same <audio> went from 1.0 to 1.8 s
- (flip): list, outside screen 474x524: "Demo song: Number 19" is 59 px from the window's top
- (flip): list, open again 360x840: the page did not load again
- (flip): list, open again 360x840: the same <audio> went from 2.2 to 3.0 s
- (flip): list, open again 360x840: "Demo song: Number 19" is 52 px from the window's top
- (flip): list, on its side 840x360: the page did not load again
- (flip): list, on its side 840x360: the same <audio> went from 3.6 to 4.3 s
- (flip): list, on its side 840x360: "Demo song: Number 19" is 59 px from the window's top
- (flip): comment, outside screen 474x524: the page did not load again
- (flip): comment, outside screen 474x524: the same <audio> went from 7.1 to 7.8 s
- (flip): comment, outside screen 474x524: the half-typed comment is still there
- (flip): comment, open again 360x840: the page did not load again
- (flip): comment, open again 360x840: the same <audio> went from 8.3 to 9.0 s
- (flip): comment, open again 360x840: the half-typed comment is still there
- (flip): comment, on its side 840x360: the page did not load again
- (flip): comment, on its side 840x360: the same <audio> went from 9.6 to 10.3 s
- (flip): comment, on its side 840x360: the half-typed comment is still there

## Not opened

- The rest of the walk at 1080x792: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 323x792: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 360x374-larger: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 360x374-simpler: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 360x374: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 360x840-half-horizontal: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 360x840: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 384x832: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 416x657: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 466x678: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 474x524: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 616x816-flat-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 616x816-half-horizontal: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 616x816-half-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 616x816: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728-flat-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728-half-horizontal: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728-half-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728-larger: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728-simpler: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 656x728: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 669x951-flat-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 669x951-half-horizontal: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 669x951-half-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 669x951: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 678x466: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 692x717: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 728x656: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 752x835: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 816x616: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 832x384-larger: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 832x384-simpler: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 832x384: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 951x669-flat-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 951x669-half-horizontal: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 951x669-half-vertical: the app crashed at "Player, song, queue closed again"
- The rest of the walk at 951x669: the app crashed at "Player, song, queue closed again"
