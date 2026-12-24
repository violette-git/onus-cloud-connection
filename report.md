# App shapes check, run 2

Commit 391f10e8 on app-fold-screens.
**184 faults** (2164 counting every size) and 467 warnings. 567 of 2008 looks were clean: 189 screens over 38 shapes, 176s in the slowest part.


How to read this: one line is one thing on one page (or on many pages that share it), with the first size it went wrong at and the other sizes behind it. Sizes are width x height, then the fold or the display setting. Positions are px from the window's top left. `contact/` has every screen side by side (yellow names have faults), `screens/` has the player and the tabs at full size, `folding/` has the folding test. Faults fail the check. Warnings don't.

| Faults | Lines | Pages |
|---|---|---|
| Crashed or did not open | 10 | 5 |
| Error in the console | 1 | 1 |
| Bars: the app does not fill the window | 1 | 167 |
| Scrolls sideways | 57 | 23 |
| Player: a key is out of reach without scrolling | 35 | 6 |
| On the crease | 15 | 4 |
| Button, link or field cut off at the side | 23 | 15 |
| Behind the tabs or the small player at the end of the page | 7 | 10 |
| Could not be pressed | 5 | 5 |
| Text cut off | 23 | 10 |
| Text squeezed into a narrow strip | 7 | 5 |

| Warnings | Lines | Pages |
|---|---|---|
| Smaller than 40 x 40 to press | 450 | 130 |
| Name squeezed to a few letters | 14 | 18 |
| Words wider than their button | 1 | 1 |
| Tab on the crease of a half-folded phone | 2 | 2 |

## Faults

### Crashed or did not open (10)

**Community, song on**
- `page` "THIS PAGE HIT A SNAG Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 669x951-half-vertical, 656x728-half-vertical, 323x792, 616x816, 678x466, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `page` "This page hit a snag Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Explore, song on**
- `page` "THIS PAGE HIT A SNAG Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 669x951-half-vertical, 656x728-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `page` "This page hit a snag Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Library, song on**
- `page` "THIS PAGE HIT A SNAG Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 669x951-half-vertical, 656x728-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `page` "This page hit a snag Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Listen, song on**
- `page` "THIS PAGE HIT A SNAG Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 669x951-half-vertical, 656x728-half-vertical, 678x466, 616x816, 323x792, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `page` "This page hit a snag Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**You, song on**
- `page` "THIS PAGE HIT A SNAG Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 669x951-half-vertical, 656x728-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 1080x792, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `page` "This page hit a snag Something on this screen stopped working. Reloadi": The app's frame (.oa-app) is not on the page (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

### Error in the console (1)

**Listen, song on**
- `page`: TypeError: n is not a function
    at gg (http://localhost:4173/assets/index-78yBzXEk.js:9:22175)
    at yg (http://localhost:4173/assets/index-78yBzXEk.js:9:23860)
    at u0 (http://localhost:4173/assets/index-78yBzXEk.js:9:41274)
    at http://localhost:4173/assets/index-78yBzXEk.js:9:40177
    at (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 678x466, 616x816, 323x792, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Bars: the app does not fill the window (1)

**167 pages: Listen, radio, Listen, radio, up next, Listen, radio, comments, Listen, radio, more, Make sheet and more**
- `div#root > div.oa-app`: The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 656x728, 832x384, 951x669, 656x728-half-vertical, 669x951-half-vertical, 656x728-larger, 616x816, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 951x669-half-vertical, 616x816-half-vertical, 832x384-simpler, 1080x792, 728x656, 616x816-flat-vertical, 951x669-flat-vertical

### Scrolls sideways (57)

**/challenges**
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover` "Open for entries 4 days left Demo challenge: a first dance song Demo b": The page is 368 wide in a window of 360: this reaches 363.7 (360x374)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > div.flex.flex-wrap` "Open for entries 4 days left": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > h3.mt-3.text-lg` "Demo challenge: a first dance song": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > p.line-clamp-3.text-sm` "Demo brief. A slow, warm song for a first dance at a small wedding. So": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)

**/explore?tab=genres&genre=Soul**
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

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
- `main#main > div.container-onus.py-12 > section.mt-8 > div.radio-channels.-mx-6` "ONUS Radio LIVE Everything sent to ONUS, all day. Shows change by the ": The page is 482 wide in a window of 474: this reaches 482 (474x524). Also at 360x374, 323x792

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
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "CONFIRM LINK DECLINE": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792

**/u/demo_you?tab=collaborators**
- `ul.grid.gap-4 > div.card.flex > div.mt-3.text-sm > span.block.text-xs` "Last time Dec 24": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div#profile-panel > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/followers**
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/following**
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/vault**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**/vault?kind=stray_ad_lib**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524

**6 pages: /u/demo_you/followers, /u/demo_you/following, /u/demo_you?tab=collaborators, /explore?tab=musicians&open=collabs, /explore?tab=musicians and more**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

### Player: a key is out of reach without scrolling (35)

**/**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384

**/player**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 832x384

**/player, radio**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 832x384-larger, 832x384-simpler

**/radio**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

**Listen, radio**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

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

### On the crease (15)

**/player, radio**
- `div.oa-scale > button` "ONUS": It sits at 269.5,60 to 399.5,106, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 70.5,743 to 435.1,785, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 286.5,867 to 382.5,937, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**/radio**
- `span.oa-seg > button` "Radio": It sits at 281.5,10 to 348.6,54, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,454 to 428.6,496, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,578 to 376,648, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, radio**
- `span.oa-seg > button` "Radio": It sits at 281.5,10 to 348.6,54, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 951x669-half-vertical, 616x816-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 951x669-half-vertical, 616x816-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,454 to 428.6,496, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 951x669-half-vertical, 616x816-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,578 to 376,648, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 951x669-half-vertical, 616x816-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song**
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 70.5,689 to 435.1,731, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-run > input` "Move through the song": It sits at 112,769 to 557,813, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys.oa-slim > button.oa-go` "Pause": It sits at 286.5,813 to 382.5,883, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-acts > button.oa-key` "Queue": It sits at 306.5,887 to 362.5,943, on the crease at 334.5 from the left (669x951-half-vertical). Also at 656x728-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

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
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,263 to 328.9,299, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": It sits at 224.7,453 to 328.9,489, and the window is 323 wide (323x792)

### Behind the tabs or the small player at the end of the page (7)

**10 pages: Listen, radio, /radio, /radio?ch=human, /radio?ch=picks, /radio?ch=nope and more**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Like, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 10": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

### Could not be pressed (5)

**Community tab**
- `page` "Community tab": Could not be pressed: locator.click: Timeout 3000ms exceeded. (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Explore tab**
- `page` "Explore tab": Could not be pressed: locator.click: Timeout 3000ms exceeded. (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 678x466, 616x816, 323x792, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Library tab**
- `page` "Library tab": Could not be pressed: locator.click: Timeout 3000ms exceeded. (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Listen tab**
- `page` "Listen tab": Could not be pressed: locator.click: Timeout 3000ms exceeded. (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 728x656, 474x524, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**You tab**
- `page` "You tab": Could not be pressed: locator.click: Timeout 3000ms exceeded. (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 323x792, 616x816, 678x466, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 474x524, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Text cut off (23)

**/challenges**
- `ul.grid.gap-4 > li.card.card-hover > p.mt-3.flex > span` "Tue, Dec 22, 1:07 AM to Tue, Dec 29, 1:07 AM Central": Text at 57,1101.2 to 340.4,1115.2 runs off the window (323 wide) (323x792)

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

### Smaller than 40 x 40 to press (450)

**/challenges**
- `section.card.space-y-4 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "DRAFT FROM TOP REQUEST": 232.5 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.divide-y.divide-ink-600 > li.flex.flex-col > div.min-w-0 > a.block.truncate` "Demo challenge: draft for next week": 283.9 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.space-y-4 > ul.divide-y.divide-ink-600 > li.flex.flex-col > button.inline-flex.select-none` "OPEN IT": 79.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": 214 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/challenges/3101**
- `div.container-onus.py-10 > header.mt-6 > p.mt-2.text-sm > a.link` "From the request: Demo request: first dance song": 305.7 x 15 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DC Demo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "ON SHORTLIST": 148.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Paper Boats": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/challenges/3102**
- `ol.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DY Demo You · @demo_you": 182.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ol.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Porch Light": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DL Demo Listener · @demo_listener": 245.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song with a deliberately long title to test how rows truncate on ": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/chat**
- `section.card.mt-10 > ul.mt-4.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "SAVE": 59.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/chat/collabs**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Listener": 107.1 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.chat-actions.-mx-2 > button.btn-quiet` "Reply": 71.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/chat/general**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Creator": 102.6 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.chat-actions.-mx-2 > button.btn-quiet` "Reply": 71.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/collabs**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs?role=mixer**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.container-onus.py-12 > div.mt-10.flex > div.flex.flex-col > button.inline-flex.select-none` "SAVE THIS SEARCH": 176.6 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/401**
- `div.min-w-0.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `ul.space-y-3 > li.rounded-card.border > div.flex.items-start > a.min-w-0.rounded-md` "DY Demo You · 7m ago": 168.8 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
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
- `div.container-onus.py-12 > div.flex.flex-col > div.flex.shrink-0 > a.inline-flex.select-none` "CURATOR PICKS RADIO": 205 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-10 > section.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "STOP CURATING": 132.2 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.space-y-4 > article.card.space-y-4 > div.flex.flex-wrap > a.rounded-md` "DC Demo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `h3#queue-song-h > a` "Demo song: Night Bus Home": 240 x 22 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-3 > li.card.p-4 > div.flex.flex-wrap > a.min-w-0.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/detective/1801**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > section.card.space-y-4 > div.flex.flex-wrap > button.inline-flex.min-h-8` "pop": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/1802**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.space-y-8 > section.card.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/1803**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/new**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "One of my songs": 163 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/explore?tab=genres**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

**/explore?tab=genres&genre=Pop**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.space-y-8 > div.space-y-10 > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOW GENRE": 154.7 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/explore?tab=genres&genre=Soul**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-8 > div.space-y-10 > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING GENRE": 181 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835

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
- `div.grid.gap-8 > div.min-w-0 > div.flex.flex-wrap > a.inline-flex.select-none` "ADD A SONG": 133.4 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.flex.items-center` "See all trending songs": 68.1 x 28 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.text-sm.font-medium` "See this week's challenge": 161.6 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 234 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0.flex-1 > div.mt-3.flex > div.flex.items-center > button.inline-flex.select-none` "ATTACH A SONG": 131.2 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 9 more (report.json)

**/find**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 127.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "SAVE THIS SEARCH": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/find?role=vocalist&available=1**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 147.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "SAVE THIS SEARCH": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/forum/1301**
- `div.mx-auto.max-w-3xl > article.mt-6 > div.flex.flex-wrap > a` "Prompts": 68.4 x 27 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-6 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 101.3 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5 > a.group.mt-2` "Demo song: Night Bus Home Made with Suno v4.5+ The artist's AI label: ": 341.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5.flex > button.btn-quiet` "Report topic": 107.7 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ol.space-y-3 > li.rounded-card.border > div.flex.items-start > a.flex.min-w-0` "DY Demo You · 1h ago": 158.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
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
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/lineups/1601**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/1602**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `section.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/1603**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/make**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See prompt recipes": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/me/song-files**
- `ul.mt-3.grid > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Treblo Tidewater": 278.8 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/notifications**
- `div.mx-auto.max-w-2xl > div.flex.flex-col > div.flex.shrink-0 > button.inline-flex.select-none` "MARK ALL READ": 157.4 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/play**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Tune in": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/playlists/1101**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "PLAY": 82.1 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/playlists/1102**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/posts/801**
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 189.4 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > div.mt-4 > a.group.mt-2` "Demo song: Night Bus Home Made with Suno v4.5+ The artist's AI label: ": 341.5 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.btn-quiet.ml-auto` "Report": 77.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.card.mt-4 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "COMMENT": 93.9 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 3 more (report.json)

**/radio/station**
- `section.mt-10.grid > div.min-w-0 > p.mt-2.font-mono > a.link.text-fg-soft` "@demo_creator": 109.2 x 18 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.min-w-0 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.mt-5.flex > div.w-full.max-w-xs > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `section.mt-10.grid > div.min-w-0 > div.mt-5.flex > button.btn-quiet` "Report this song": 130.5 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/recipes**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Paper lanterns": 184.9 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?q=zzzzqq**
- `div.container-onus.py-12 > div.mt-10.flex > div.relative.w-full > button.absolute.inline-flex` "Clear search": 28 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=mine**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=used**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes/3101**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 236.2 x 27.6 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > button.inline-flex.items-center` "Like, 0 likes": 51.8 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/recipes/3101?edit=1**
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 100.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/recipes/3102**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > p.mt-3.flex > a.link` "Demo recipe: Porch light soul": 181.1 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section.card.p-5 > ul.space-y-3.text-sm > details.mt-1 > summary.btn-quiet.cursor-pointer` "Show both prompts": 127.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 1 more (report.json)

**/recipes/3103**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DL Demo Listener": 142.1 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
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
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "LEAVE RELAY": 113.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/relays/3202**
- `section.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo Creator": 75.2 x 16 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 10.1 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/relays/3203**
- `div.grid.gap-3 > div.rounded-lg.border > div.flex.items-center > button.btn-quiet` "Copy style": 69.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > section.card.space-y-5 > summary.btn-quiet.cursor-pointer` "See who wrote each piece": 162.5 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 10.1 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/relays/3204**
- `section.card.p-5 > ol.mt-3.space-y-2 > li.flex.flex-wrap > button.btn-quiet.btn-quiet-danger` "Take out Demo Listener": 86.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "REMOVE RELAY": 152.5 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": 10.1 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 656x728, 752x835

**/relays/new**
- `form.card.mt-10 > ol.space-y-2 > li.flex.flex-wrap > select.input.h-9` "Style tag Lyric line Section tag": 154 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 1 down": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > form.card.mt-10 > div.mt-3.flex > button.inline-flex.select-none` "ADD A PIECE": 134.7 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/requests**
- `main#main > div.container-onus.py-12 > section.card.flex > a.inline-flex.shrink-0` "Enter or listen": 110.5 x 20 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-12 > div.mt-10.flex > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All genres": 124 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/requests/101**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DY Demo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "EDIT GOAL OR LAST DAY": 212 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > div.mt-6.border-t > div.mt-4.flex > button.inline-flex.select-none` "CHANGE MY BACKING": 195.7 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 4 more (report.json)

**/requests/102**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DL Demo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `main#main > div.container-onus.py-10 > div.flex.items-start > a.shrink-0.font-semibold` "Open the challenge": 124.1 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/requests/103**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DL Demo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > div.mt-6.border-t > div.mt-4.flex > button.inline-flex.select-none` "CHANGE MY BACKING": 195.7 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/requests/104**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DY Demo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-4.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > div.mt-4.space-y-3 > div.flex.flex-wrap > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 3 more (report.json)

**/requests/new**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/reset**
- `div.card.mx-auto > form.mt-7.space-y-5 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/rooms/4101**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DC Demo Creator Vocalist · 5h ago · 1:01": 159.1 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A LINK": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.p-5 > ul.mt-3.space-y-2 > li.flex.items-center > a.flex.min-w-0` "DC Demo Creator Vocalist": 128.7 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-3.space-y-2 > li.flex.items-center > span.flex.shrink-0 > a.text-xs.text-fg-subtle` "From a room": 67.8 x 16 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/rooms/4102**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DY Demo You Producer · 1h ago": 133.4 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A LINK": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song: Demo song: Night Bus Home": 296.1 x 20 to press (656x728). Also at 474x524, 752x835, 832x384, 951x669

**/rooms/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/seals**
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "COPY PRIVATE LINK": 179.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > a.inline-flex.select-none` "EDIT": 81.2 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.mt-4 > li.rounded-card.border > div.mt-2.flex > button.inline-flex.select-none` "HIDE FROM MY PROFILE": 182.6 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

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
- `div.min-w-0.space-y-8 > div.space-y-4 > section.rounded-card.border > button.inline-flex.select-none` "SET UP WEATHER TAKES": 213 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "love, 2. Add yours": 58.4 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 45 more (report.json)

**/songs/701/family**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DY Demo You": 84.8 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/701/family?add=1**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DY Demo You": 84.8 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/702**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 58.4 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `li#accident-00000000-0000-4000-8000-000000001702 > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove the moment at 2:25": 87.8 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > aside.min-w-0.space-y-4 > p.inline-flex.items-center > a.link` "Fooled 39% of 23 listeners in ONUS Guess": 288 x 16 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/songs/702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DC Demo Creator": 105.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 209.1 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/songs/703**
- `section.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `section.space-y-3 > div.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "MATCH MY WEATHER": 189.5 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/songs/705**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > ul.mt-4.flex > a.flex.items-center` "DL Demo Listener": 142.1 x 34 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/songs/706**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Treblo": 114.5 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0.space-y-8 > div.space-y-4 > section.rounded-card.border > button.inline-flex.select-none` "SET UP WEATHER TAKES": 213 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > a.inline-flex.select-none` "SEAL THIS SONG": 161.3 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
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
- `div#profile-panel > div.mb-5.flex > a.inline-flex.select-none` "ADD SONG": 121.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > section.card.mt-8 > div.flex.items-start > button.inline-flex.h-9` "Hide this card": 36 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-5.space-y-4 > li.border-t.border-ink-600 > div.mt-2.flex > button.inline-flex.min-h-8` "AI": 41.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=collaborators**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=playlists**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > div.mb-5.flex > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=posts**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo You": 155 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mx-auto.max-w-2xl > article.card.p-4 > footer.mt-4.flex > button.inline-flex.items-center` "Like, 0 likes": 51.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mx-auto.max-w-2xl > article.card.p-4 > footer.mt-4.flex > a.rounded-md.py-1` "Comments, 0": 41.8 x 34.6 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you?tab=videos**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > div.mb-5.flex > button.inline-flex.select-none` "ADD VIDEO": 123.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#profile-panel > ul.grid.gap-6 > li.min-w-0 > button.btn-quiet.btn-quiet-danger` "Remove video": 118.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you/followers**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/u/demo_you/following**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/vault**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 116.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > button.inline-flex.min-h-8` "Me too · 1 , you said you heard it too. Press to undo.": 124 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/vault?kind=stray_ad_lib**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 96.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**10 pages: /u/demo_creator?tab=credits, /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos and more**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > button.inline-flex.items-center` "4 songs": 50 x 28 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669

**10 pages: Listen, radio, comments, /songs/703, /songs/706, /radio/station, /songs/709 and more**
- `div.card.mt-3 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "COMMENT": 93.9 x 36 to press (360x374). Also at 384x832, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 951x669, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 616x816, 678x466, 669x951-flat-vertical, 656x728-flat-vertical, 656x728, 656x728-simpler, 669x951, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 616x816-half-vertical, 951x669-half-vertical, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical

**10 pages: Listen, radio, more, /songs/703, /songs/706, /radio/station, /songs/709 and more**
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 28 x 28 to press (360x374). Also at 384x832, 360x374-larger, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 951x669, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 616x816, 656x728-larger, 678x466, 669x951-flat-vertical, 656x728-flat-vertical, 656x728, 656x728-simpler, 669x951, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 951x669-half-vertical, 616x816-half-vertical, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical

**13 pages: Listen, radio, /radio, /player, radio, Player, song, /radio?ch=heavy and more**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (360x374). Also at 384x832, 360x374-larger, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 323x792, 474x524, 656x728, 832x384, 951x669, 416x657, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 656x728-larger, 616x816, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 360x840, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 832x384-larger, 951x669-half-vertical, 616x816-half-vertical, 832x384-simpler, 1080x792, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (360x374). Also at 384x832, 360x374-larger, 360x840-half-horizontal, 323x792, 474x524, 832x384, 951x669, 416x657, 466x678, 360x374-simpler, 678x466, 816x616, 360x840, 951x669-half-horizontal, 832x384-larger, 951x669-half-vertical, 832x384-simpler, 728x656, 951x669-flat-vertical

**6 pages: /songs/701/family, /songs/701/family?add=1, /rooms/4101, /rooms/4102, /notifications and more**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "CONFIRM LINK": 145 x 36 to press (656x728). Also at 832x384, 951x669, 360x374, 752x835, 474x524, 323x792

**6 pages: /songs/703, /songs/709, /songs/705, /songs/707, /songs/708 and more**
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.btn-quiet.ml-auto` "Report": 77.6 x 32 to press (323x792). Also at 474x524, 752x835, 951x669, 360x374, 656x728, 832x384

**6 pages: /songs/706, /songs/709, /songs/707, /songs/708, /songs/701 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Treblo , open on Treblo": 127.5 x 26 to press (360x374). Also at 474x524, 951x669, 323x792, 752x835, 832x384, 656x728

**7 pages: /songs/703, /songs/706, /songs/709, /songs/705, /songs/707 and more**
- `div.mt-6.grid > aside.min-w-0.space-y-4 > section.card.p-5 > a.inline-flex.select-none` "REQUEST A SONG": 143.2 x 36 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728

**7 pages: /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos, /u/demo_you?tab=collaborators and more**
- `li.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "YouTube": 73.6 x 20 to press (832x384). Also at 951x669, 656x728, 752x835, 323x792, 360x374, 474x524

**8 pages: /detective, /detective?status=revealed, /lineups, /lineups?status=closed, /relays and more**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN CASES": 107.1 x 36 to press (323x792). Also at 360x374, 474x524, 656x728, 951x669, 752x835, 832x384

**8 pages: /explore?tab=musicians, /explore?tab=genres&genre=Soul, /explore?tab=genres&genre=Pop, /u/demo_you?tab=collaborators, /u/demo_you/followers and more**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Newcomer": 127.7 x 26 to press (360x374). Also at 474x524, 832x384, 656x728, 951x669, 752x835, 323x792
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": 104.2 x 36 to press (360x374). Also at 474x524, 832x384, 656x728, 951x669, 752x835, 323x792

**8 pages: /songs/703, /songs/706, /songs/709, /songs/705, /songs/707 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728
- `div.min-w-0.space-y-8 > section.card.p-5 > div.flex.flex-wrap > a.link.text-sm` "See the whole family tree": 153.9 x 20 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728
- `section#happy-accidents > div.flex.flex-wrap > button.inline-flex.select-none` "MARK A MOMENT": 164.8 x 36 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728
- `div.mt-6.grid > aside.min-w-0.space-y-4 > section.card.p-4 > a.mt-1.block` "See all songs": 257 x 36 to press (323x792). Also at 360x374, 474x524, 752x835, 951x669, 832x384, 656x728

**9 pages: /u/demo_creator?tab=credits, /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos and more**
- `section.card.relative > div.relative.px-5 > ul.flex.flex-wrap > a.inline-flex.items-center` "2nd place : Demo challenge: a road trip singalong": 94.6 x 28 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669
- `div.container-onus.py-8 > div.mt-8 > div.mb-3.flex > a.min-w-0.truncate` "Demo song: Paper Boats": 188.5 x 28 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669
- `div.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 832x384, 360x374, 474x524, 752x835, 323x792, 951x669

**Library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (360x374). Also at 384x832, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 616x816, 323x792, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 669x951, 360x840, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 951x669-half-vertical, 616x816-half-vertical, 474x524, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, radio, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (360x374). Also at 384x832, 360x374-larger, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 323x792, 616x816, 656x728-larger, 678x466, 669x951-flat-vertical, 656x728-flat-vertical, 656x728-simpler, 669x951, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 951x669-half-vertical, 616x816-half-vertical, 474x524, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 130.5 x 32 to press (360x374). Also at 384x832, 360x374-larger, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 323x792, 616x816, 656x728-larger, 678x466, 669x951-flat-vertical, 656x728-flat-vertical, 656x728-simpler, 669x951, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 951x669-half-vertical, 616x816-half-vertical, 474x524, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (360x374). Also at 384x832, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384, 360x374-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical, 323x792, 616x816, 678x466, 669x951-flat-vertical, 656x728-flat-vertical, 656x728-simpler, 669x951, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 692x717, 951x669, 656x728, 951x669-half-vertical, 616x816-half-vertical, 474x524, 1080x792, 832x384-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song, queue**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 669x951-half-vertical, 656x728-half-vertical, 323x792, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 951x669, 692x717, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 1080x792, 728x656, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Trending, song on**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 294 x 20 to press (360x374). Also at 384x832, 752x835, 360x374-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 669x951, 816x616, 656x728-simpler, 951x669-half-horizontal, 616x816-half-horizontal, 692x717, 951x669, 656x728, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Name squeezed to a few letters (14)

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

**6 pages: /u/demo_you?tab=collaborators, /u/demo_you/followers, /u/demo_you/following, /explore?tab=musicians&open=collabs, /explore?tab=musicians and more**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

**Trending, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 27 px wide, so nearly all of it is dots (360x374). Also at 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 360x840

### Words wider than their button (1)

**/guess**
- `section.card.space-y-7 > div.grid.grid-cols-2 > button.flex.flex-col > span.flex.items-center` "AI+HUMAN": The words are 103 wide in a button of 106.5 (951x669). Also at 656x728, 752x835, 832x384

### Tab on the crease of a half-folded phone (2)

**/radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Listen, radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 951x669-half-vertical, 616x816-half-vertical

## Not opened

- Player, song, add to a playlist at 1080x792: no button for it on this shape
- Player, song, add to a playlist at 323x792: no button for it on this shape
- Player, song, add to a playlist at 360x374-larger: no button for it on this shape
- Player, song, add to a playlist at 360x374-simpler: no button for it on this shape
- Player, song, add to a playlist at 360x374: no button for it on this shape
- Player, song, add to a playlist at 360x840-half-horizontal: no button for it on this shape
- Player, song, add to a playlist at 360x840: no button for it on this shape
- Player, song, add to a playlist at 384x832: no button for it on this shape
- Player, song, add to a playlist at 416x657: no button for it on this shape
- Player, song, add to a playlist at 466x678: no button for it on this shape
- Player, song, add to a playlist at 474x524: no button for it on this shape
- Player, song, add to a playlist at 616x816-flat-vertical: no button for it on this shape
- Player, song, add to a playlist at 616x816-half-horizontal: no button for it on this shape
- Player, song, add to a playlist at 616x816-half-vertical: no button for it on this shape
- Player, song, add to a playlist at 616x816: no button for it on this shape
- Player, song, add to a playlist at 656x728-flat-vertical: no button for it on this shape
- Player, song, add to a playlist at 656x728-half-horizontal: no button for it on this shape
- Player, song, add to a playlist at 656x728-half-vertical: no button for it on this shape
- Player, song, add to a playlist at 656x728-larger: no button for it on this shape
- Player, song, add to a playlist at 656x728-simpler: no button for it on this shape
- Player, song, add to a playlist at 656x728: no button for it on this shape
- Player, song, add to a playlist at 669x951-flat-vertical: no button for it on this shape
- Player, song, add to a playlist at 669x951-half-horizontal: no button for it on this shape
- Player, song, add to a playlist at 669x951-half-vertical: no button for it on this shape
- Player, song, add to a playlist at 669x951: no button for it on this shape
- Player, song, add to a playlist at 678x466: no button for it on this shape
- Player, song, add to a playlist at 692x717: no button for it on this shape
- Player, song, add to a playlist at 728x656: no button for it on this shape
- Player, song, add to a playlist at 752x835: no button for it on this shape
- Player, song, add to a playlist at 816x616: no button for it on this shape
- Player, song, add to a playlist at 832x384-larger: no button for it on this shape
- Player, song, add to a playlist at 832x384-simpler: no button for it on this shape
- Player, song, add to a playlist at 832x384: no button for it on this shape
- Player, song, add to a playlist at 951x669-flat-vertical: no button for it on this shape
- Player, song, add to a playlist at 951x669-half-horizontal: no button for it on this shape
- Player, song, add to a playlist at 951x669-half-vertical: no button for it on this shape
- Player, song, add to a playlist at 951x669: no button for it on this shape
- Player, song, comments at 1080x792: no button for it on this shape
- Player, song, comments at 323x792: no button for it on this shape
- Player, song, comments at 360x374-larger: no button for it on this shape
- Player, song, comments at 360x374-simpler: no button for it on this shape
- Player, song, comments at 360x374: no button for it on this shape
- Player, song, comments at 360x840-half-horizontal: no button for it on this shape
- Player, song, comments at 360x840: no button for it on this shape
- Player, song, comments at 384x832: no button for it on this shape
- Player, song, comments at 416x657: no button for it on this shape
- Player, song, comments at 466x678: no button for it on this shape
- Player, song, comments at 474x524: no button for it on this shape
- Player, song, comments at 616x816-flat-vertical: no button for it on this shape
- Player, song, comments at 616x816-half-horizontal: no button for it on this shape
- Player, song, comments at 616x816-half-vertical: no button for it on this shape
- Player, song, comments at 616x816: no button for it on this shape
- Player, song, comments at 656x728-flat-vertical: no button for it on this shape
- Player, song, comments at 656x728-half-horizontal: no button for it on this shape
- Player, song, comments at 656x728-half-vertical: no button for it on this shape
- Player, song, comments at 656x728-larger: no button for it on this shape
- Player, song, comments at 656x728-simpler: no button for it on this shape
- Player, song, comments at 656x728: no button for it on this shape
- Player, song, comments at 669x951-flat-vertical: no button for it on this shape
- Player, song, comments at 669x951-half-horizontal: no button for it on this shape
- Player, song, comments at 669x951-half-vertical: no button for it on this shape
- Player, song, comments at 669x951: no button for it on this shape
- Player, song, comments at 678x466: no button for it on this shape
- Player, song, comments at 692x717: no button for it on this shape
- Player, song, comments at 728x656: no button for it on this shape
- Player, song, comments at 752x835: no button for it on this shape
- Player, song, comments at 816x616: no button for it on this shape
- Player, song, comments at 832x384-larger: no button for it on this shape
- Player, song, comments at 832x384-simpler: no button for it on this shape
- Player, song, comments at 832x384: no button for it on this shape
- Player, song, comments at 951x669-flat-vertical: no button for it on this shape
- Player, song, comments at 951x669-half-horizontal: no button for it on this shape
- Player, song, comments at 951x669-half-vertical: no button for it on this shape
- Player, song, comments at 951x669: no button for it on this shape
- Player, song, more at 1080x792: no button for it on this shape
- Player, song, more at 323x792: no button for it on this shape
- Player, song, more at 360x374-larger: no button for it on this shape
- Player, song, more at 360x374-simpler: no button for it on this shape
- Player, song, more at 360x374: no button for it on this shape
- Player, song, more at 360x840-half-horizontal: no button for it on this shape
- Player, song, more at 360x840: no button for it on this shape
- Player, song, more at 384x832: no button for it on this shape
- Player, song, more at 416x657: no button for it on this shape
- Player, song, more at 466x678: no button for it on this shape
- Player, song, more at 474x524: no button for it on this shape
- Player, song, more at 616x816-flat-vertical: no button for it on this shape
- Player, song, more at 616x816-half-horizontal: no button for it on this shape
- Player, song, more at 616x816-half-vertical: no button for it on this shape
- Player, song, more at 616x816: no button for it on this shape
- Player, song, more at 656x728-flat-vertical: no button for it on this shape
- Player, song, more at 656x728-half-horizontal: no button for it on this shape
- Player, song, more at 656x728-half-vertical: no button for it on this shape
- Player, song, more at 656x728-larger: no button for it on this shape
- Player, song, more at 656x728-simpler: no button for it on this shape
- Player, song, more at 656x728: no button for it on this shape
- Player, song, more at 669x951-flat-vertical: no button for it on this shape
- Player, song, more at 669x951-half-horizontal: no button for it on this shape
- Player, song, more at 669x951-half-vertical: no button for it on this shape
- Player, song, more at 669x951: no button for it on this shape
- Player, song, more at 678x466: no button for it on this shape
- Player, song, more at 692x717: no button for it on this shape
- Player, song, more at 728x656: no button for it on this shape
- Player, song, more at 752x835: no button for it on this shape
- Player, song, more at 816x616: no button for it on this shape
- Player, song, more at 832x384-larger: no button for it on this shape
- Player, song, more at 832x384-simpler: no button for it on this shape
- Player, song, more at 832x384: no button for it on this shape
- Player, song, more at 951x669-flat-vertical: no button for it on this shape
- Player, song, more at 951x669-half-horizontal: no button for it on this shape
- Player, song, more at 951x669-half-vertical: no button for it on this shape
- Player, song, more at 951x669: no button for it on this shape
