# App shapes check, run 50

Commit 1716d4ae on app-fold-new-2.
**152 faults** (2232 counting every size) and 304 warnings. 2032 of 2117 looks were clean: 202 screens over 40 shapes, 130s in the slowest part.


How to read this: one line is one thing on one page (or on many pages that share it), with the first size it went wrong at and the other sizes behind it. Sizes are width x height, then the fold or the display setting. Positions are px from the window's top left. `contact/` has every screen side by side (yellow names have faults), `screens/` has the player and the tabs at full size, `folding/` has the folding test. Faults fail the check. Warnings don't.

| Faults | Lines | Pages |
|---|---|---|
| Button, link or field under something else | 140 | 3 |
| Behind the tabs or the small player at the end of the page | 12 | 3 |

| Warnings | Lines | Pages |
|---|---|---|
| Smaller than 40 x 40 to press | 288 | 127 |
| Name squeezed to a few letters | 11 | 11 |
| Words wider than their button | 2 | 2 |
| Tab on the crease of a half-folded phone | 3 | 3 |

## Faults

### Button, link or field under something else (140)

**/explore**
- `li.oa-row > button.oa-main` "Play Demo song: Paper Boats by demo_creator": Under span.oa-txt > b (Demo song: Treblo Tidewater) even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.oa-row > button.oa-tap` "More for Demo song: Paper Boats": Under li.oa-row > button.oa-tap (More for Demo song: Treblo Tidewater) even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": Under span.oa-txt > b (Demo song: Udio Glass Harbor) even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.oa-row > button.oa-tap` "More for Demo song: Porch Light": Under li.oa-row > button.oa-tap (More for Demo song: Udio Glass Harbor) even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.oa-row > button.oa-main` "Play Demo song: backed birthday song by demo_creator": Under span.oa-txt > b (Demo song: Porch Session Take Two) even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.oa-row > button.oa-tap` "More for Demo song: backed birthday song": Under button.oa-tap > svg.lucide.lucide-ellipsis even when scrolled into view (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `main#main > div.pb-6 > a.oa-guess` "Guess who made itFive clips a day. Call the label. Every day you play ": Under span.oa-txt > span.inline-flex.shrink-0 > span.made-tag.made-tag-model (Made with Suno v4.5+) even when scrolled into view (323x792). Also at 474x524, 832x384, 360x374
- `div.oa-sec > a` "All genres: Flip the crate": Under ul.oa-rows > li.oa-row (Demo song: Treblo TidewaterMade with Tre) even when scrolled into view (323x792). Also at 474x524, 832x384, 360x374
- `ul.oa-crate > a.oa-spine` "Pop": Under li.oa-row > button.oa-main (Open Demo song: Eleven Orchard) even when scrolled into view (323x792). Also at 474x524, 656x728, 951x669
- `ul.oa-crate > a.oa-spine` "Hip hop": Under span.oa-txt > b (Demo song: Eleven Orchard) even when scrolled into view (323x792). Also at 474x524, 656x728, 951x669
- `ul.oa-crate > a.oa-spine` "R&B": Under span.oa-txt > b (Demo song: Eleven Orchard) even when scrolled into view (323x792). Also at 474x524, 656x728, 951x669
- `ul.oa-crate > a.oa-spine` "Rock": Under span.oa-txt > b (Demo song: Eleven Orchard) even when scrolled into view (323x792). Also at 474x524, 656x728, 951x669
- and 30 more (report.json)

**Explore**
- `li.oa-row > button.oa-main` "Play Demo song: Paper Boats by demo_creator": Under button.oa-main > span.oa-txt (Demo song: Treblo TidewaterMade with Tre) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: Paper Boats": Under button.oa-tap > svg.lucide.lucide-ellipsis > circle even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": Under button.oa-main > span.oa-txt (Demo song: Eleven OrchardMade with Eleve) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: Porch Light": Under button.oa-tap > svg.lucide.lucide-ellipsis even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-main` "Play Demo song: backed birthday song by demo_creator": Under button.oa-main > span.oa-txt (Demo song: Udio Glass HarborMade with Ud) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: backed birthday song": Under button.oa-tap > svg.lucide.lucide-ellipsis > circle even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical
- `ul.oa-crate > a.oa-spine` "R&B": Under span.oa-txt > b (Demo song: Night Bus Home) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Country": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Drum and bass": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Soul": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Metal": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Afrobeats": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 474x524, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- and 37 more (report.json)

**Explore, song on**
- `li.oa-row > button.oa-main` "Play Demo song: Paper Boats by demo_creator": Under button.oa-main > span.oa-txt (Demo song: Treblo TidewaterMade with Tre) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: Paper Boats": Under button.oa-tap > svg.lucide.lucide-ellipsis > circle even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": Under button.oa-main > span.oa-txt (Demo song: Eleven OrchardMade with Eleve) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: Porch Light": Under button.oa-tap > svg.lucide.lucide-ellipsis even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-main` "Play Demo song: backed birthday song by demo_creator": Under button.oa-main > span.oa-txt (Demo song: Udio Glass HarborMade with Ud) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `li.oa-row > button.oa-tap` "More for Demo song: backed birthday song": Under button.oa-tap > svg.lucide.lucide-ellipsis > circle even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `ul.oa-crate > a.oa-spine` "R&B": Under span.oa-txt > b (Demo song: Night Bus Home) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Country": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Drum and bass": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Soul": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Metal": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- `ul.oa-crate > a.oa-spine` "Afrobeats": Under div.oa-peek > ul.oa-rows (1Demo song: Night Bus HomeMade with Suno) even when scrolled into view (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 656x728-simpler, 616x816-flat-vertical, 951x669-flat-vertical, 323x792, 656x728-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 656x728-half-vertical
- and 37 more (report.json)

### Behind the tabs or the small player at the end of the page (12)

**/explore**
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": At the end of the page it sits at 26,-5 to 419.5,59, behind div.oa-foot > nav.oa-tabs (951x669)
- `li.oa-row > button.oa-main` "Open Demo song: Eleven Orchard": At the end of the page it sits at 26,-5 to 419.5,59, behind div.oa-foot > nav.oa-tabs (951x669)

**Explore**
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": At the end of the page it sits at 26,-22 to 419.5,42, behind div.oa-foot > nav.oa-tabs (951x669-strip). Also at 951x669-half-horizontal, 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical
- `li.oa-row > button.oa-main` "Open Demo song: Eleven Orchard": At the end of the page it sits at 26,-22 to 419.5,42, behind div.oa-foot > nav.oa-tabs (951x669-strip). Also at 951x669-half-horizontal, 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical
- `li.oa-row > button.oa-main` "Play Demo song: Night Bus Home by demo_creator": At the end of the page it sits at 26,113 to 484,177, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Play Demo song: Paper Boats by demo_creator": At the end of the page it sits at 26,177 to 484,241, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Open Demo song: Treblo Tidewater": At the end of the page it sits at 26,177 to 484,241, behind div.oa-foot > nav.oa-tabs (1080x792)

**Explore, song on**
- `li.oa-row > button.oa-main` "Pause Demo song: Night Bus Home by demo_creator": At the end of the page it sits at 26,43 to 484,107, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Play Demo song: Paper Boats by demo_creator": At the end of the page it sits at 26,107 to 484,171, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": At the end of the page it sits at 26,171 to 484,235, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Open Demo song: Treblo Tidewater": At the end of the page it sits at 26,107 to 484,171, behind div.oa-foot > nav.oa-tabs (1080x792)
- `li.oa-row > button.oa-main` "Open Demo song: Eleven Orchard": At the end of the page it sits at 26,171 to 484,235, behind div.oa-foot > nav.oa-tabs (1080x792)

## Warnings

### Smaller than 40 x 40 to press (288)

**/challenges**
- `ul.divide-y.divide-ink-600 > li.flex.flex-col > div.min-w-0 > a.block.truncate` "Demo challenge: draft for next week": 386 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": 305.7 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/challenges/3101**
- `div.container-onus.py-10 > header.mt-6 > p.mt-2.text-sm > a.link` "From the request: Demo request: first dance song": 305.7 x 15 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DCDemo Creator · @demo_creator": 234.9 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Paper Boats": 408 x 28 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/challenges/3102**
- `ol.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DYDemo You · @demo_you": 182.4 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.min-w-0.space-y-8 > ol.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Porch Light": 408 x 28 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DLDemo Listener · @demo_listener": 245.2 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song with a deliberately long title to test how rows truncate on ": 408 x 28 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/chat/collabs**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Listener": 107.1 x 26 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/chat/general**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Creator": 102.6 x 26 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/collabs/401**
- `div.min-w-0.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `ul.space-y-3 > li.rounded-card.border > div.flex.items-start > a.min-w-0.rounded-md` "DYDemo You · 6m ago": 167.4 x 32 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/collabs/403**
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song this is about": 185.3 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/collabs/403/edit**
- `form.card.mt-10 > div.space-y-3 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `form.card.mt-10 > div.mt-1.flex > label.inline-flex.min-h-9 > input.accent-current` ":r4:": 109.4 x 36 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.container-onus.py-12 > div.mx-auto.max-w-2xl > form.card.mt-10 > button.link.text-sm` "More details (quick tags, a Suno link)": 226 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/collabs/new**
- `form.card.mt-10 > div.space-y-3 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `form.card.mt-10 > div.mt-1.flex > label.inline-flex.min-h-9 > input.accent-current` ":r4:": 109.4 x 36 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.container-onus.py-12 > div.mx-auto.max-w-2xl > form.card.mt-10 > button.link.text-sm` "More details (quick tags, a Suno link)": 226 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/curators**
- `section.space-y-4 > article.card.space-y-4 > div.flex.flex-wrap > a.rounded-md` "DCDemo Creator · @demo_creator": 234.9 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `h3#queue-song-h > a` "Demo song: Night Bus Home": 240 x 22 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `ul.space-y-3 > li.card.p-4 > div.flex.flex-wrap > a.min-w-0.truncate` "Demo song: Porch Light": 173.3 x 26 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/detective/1801**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/detective/1802**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/detective/1803**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/explore?tab=trending**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 261 x 20 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835

**/feed**
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.flex.items-center` "Top 100 trending songs": 76.3 x 28 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.text-sm.font-medium` "See this week's challenge": 161.6 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 230 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 140.6 x 26 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `ul.space-y-4 > article.card.p-4 > footer.mt-4.flex > a.rounded-md.py-1` "Comments, 1": 41.8 x 34.6 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- and 3 more (report.json)

**/find**
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `ul.mt-4.divide-y > li.py-3 > div.mt-2.flex > button.inline-flex.items-center` "Remove saved search Demo search: Vocalist, Soul": 70.9 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/find?role=vocalist&available=1**
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.mt-2.flex > div.flex.items-center > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `ul.mt-4.divide-y > li.py-3 > div.mt-2.flex > button.inline-flex.items-center` "Remove saved search Demo search: Vocalist, Soul": 70.9 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/forum/1301**
- `div.mx-auto.max-w-3xl > article.mt-6 > div.flex.flex-wrap > a` "Prompts": 68.4 x 27 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.card.mt-6 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 101.3 x 26 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `ol.space-y-3 > li.rounded-card.border > div.flex.items-start > a.flex.min-w-0` "DYDemo You · 1h ago": 158.5 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `article.mt-6 > div.card.mt-6 > div.mt-5 > a.group.mt-2` "Suno v4.5+AIDemo song: Night Bus HomeMade with Suno v4.5+The artist's ": 341.5 x 32 to press (656x728). Also at 951x669, 474x524, 832x384, 752x835

**/guess**
- `section.card.p-5 > li.flex.items-center > span.min-w-0.truncate > a.link` "Demo Listener": 90.7 x 15 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/help**
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "1. What ONUS is": 103.9 x 28 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border > div.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835

**/lineups/1601**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/lineups/1602**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `section.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/lineups/1603**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/make**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See prompt recipes": 298 x 28 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/me/song-files**
- `ul.mt-3.grid > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Treblo Tidewater": 128.8 x 26 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/play**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Tune in": 298 x 28 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/playlists/1101**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/playlists/1102**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/posts/801**
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 183 x 26 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-6 > ul.space-y-6 > div.flex.gap-3 > a.shrink-0` "Demo Listener": 32 x 88 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.flex.gap-3 > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-medium.text-fg` "Demo Listener": 92.1 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-6 > article.card.p-4 > div.mt-4 > a.group.mt-2` "Suno v4.5+AIDemo song: Night Bus HomeMade with Suno v4.5+The artist's ": 304 x 32 to press (752x835). Also at 474x524, 832x384, 656x728, 951x669

**/radio/station**
- `section.mt-10.grid > div.min-w-0 > p.mt-2.font-mono > a.link.text-fg-soft` "@demo_creator": 109.2 x 18 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.flex.items-center > div.min-w-0.flex-1 > p.font-mono.text-xs > a` "@demo_you": 64.8 x 16 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `form.flex.flex-col > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r5:": 71.8 x 36 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Paper Boats": 26.5 x 52 to press (323x792). Also at 832x384, 656x728, 951x669, 360x374, 752x835
- and 1 more (report.json)

**/radio/station?ch=featured**
- `section.mt-10.grid > div.min-w-0 > p.mt-2.font-mono > a.link.text-fg-soft` "@demo_creator": 109.2 x 18 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `li.flex.items-center > div.min-w-0.flex-1 > p.font-mono.text-xs > a` "@demo_creator": 93.6 x 16 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `form.flex.flex-col > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r7:": 71.8 x 36 to press (323x792). Also at 474x524, 832x384, 656x728, 951x669, 360x374, 752x835
- `div.mt-5.border-t > ul.mt-2.divide-y > li.flex.items-center > a.link.line-clamp-2` "Demo song: Slow Kettle": 247.6 x 26 to press (474x524). Also at 832x384, 656x728, 951x669, 752x835
- `div.mt-6.max-w-xl > form.flex.flex-col > label.flex.cursor-pointer > input.h-5.w-5`: 442 x 38 to press (474x524). Also at 832x384, 656x728, 951x669, 752x835
- and 2 more (report.json)

**/recipes**
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Paper lanterns": 184.9 x 17 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/recipes?q=zzzzqq**
- `div.container-onus.py-12 > div.mt-10.flex > div.relative.w-full > button.absolute.inline-flex` "Clear search": 28 x 28 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes?sort=mine**
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes?sort=used**
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/recipes/3101**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DYDemo You": 114.5 x 34 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 236.2 x 27.6 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `ul.space-y-3 > li.card.p-4 > h3.font-semibold > a.underline.underline-offset-4` "Demo recipe: Night bus fork": 180.7 x 17 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `li.card.p-4 > ul.space-y-3.text-sm > details.mt-1 > summary.btn-quiet.cursor-pointer` "Show both prompts": 127.3 x 32 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > a.flex.min-w-0` "DYDemo You": 87.6 x 24 to press (474x524). Also at 832x384, 656x728, 951x669, 360x374, 752x835
- and 1 more (report.json)

**/recipes/3101?edit=1**
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes/3102**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > p.mt-3.flex > a.link` "Demo recipe: Porch light soul": 181.1 x 20 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `section.card.p-5 > ul.space-y-3.text-sm > details.mt-1 > summary.btn-quiet.cursor-pointer` "Show both prompts": 127.3 x 32 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes/3103**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DLDemo Listener": 142.1 x 34 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes/new**
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/recipes/new?song=701**
- `form.space-y-7 > div.rounded-card.border > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/relays**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: porch swing": 160.5 x 17 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/relays?status=finished**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: train window": 163.9 x 17 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/relays?status=revealed**
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: rooftop garden": 177.6 x 17 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/relays/3201**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 88.7 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/relays/3202**
- `section.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo Creator": 75.2 x 16 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 88.7 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/relays/3203**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > section.card.space-y-5 > summary.btn-quiet.cursor-pointer` "See who wrote each piece": 162.5 x 32 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 92.1 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/relays/3204**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": 100.7 x 20 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/relays/new**
- `form.card.mt-10 > ol.space-y-2 > li.flex.flex-wrap > select.input.h-9` "Style tagLyric lineSection tag": 60 x 36 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 1 down": 36 x 40 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/requests**
- `main#main > div.container-onus.py-12 > section.card.flex > a.inline-flex.shrink-0` "Enter or listen": 261 x 20 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/requests/101**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DYDemo You · @demo_you": 190.4 x 32 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.mt-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/requests/102**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DLDemo Listener · @demo_listener": 253.2 x 32 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `main#main > div.container-onus.py-10 > div.flex.items-start > a.shrink-0.font-semibold` "Open the challenge": 124.1 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `form.space-y-5 > fieldset.space-y-3 > label.flex.cursor-pointer > input.h-5.w-5`: 261 x 36 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/requests/103**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DLDemo Listener · @demo_listener": 253.2 x 32 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/requests/104**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DYDemo You · @demo_you": 190.4 x 32 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.mt-4.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.mt-10.grid > div.min-w-0.space-y-8 > details.mt-6.rounded-card > summary.cursor-pointer.text-sm` "Earlier versions (1)": 257 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.min-w-0.space-y-8 > section.card.p-5 > ul.mt-4.flex > a.flex.items-center` "DLDemo Listener": 142.1 x 34 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/reset**
- `div.card.mx-auto > form.mt-7.space-y-5 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/rooms/4101**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DCDemo CreatorVocalist · 5h ago · 1:01": 159.1 x 36 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `section.card.p-5 > ul.mt-3.space-y-2 > li.flex.items-center > a.flex.min-w-0` "DCDemo CreatorVocalist": 128.7 x 36 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `ul.mt-3.space-y-2 > li.flex.items-center > span.flex.shrink-0 > a.text-xs.text-fg-subtle` "From a room": 67.8 x 16 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `aside.min-w-0.space-y-4 > section.card.space-y-4 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song: Demo song: Porch Light": 264.4 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 656x728, 951x669

**/rooms/4102**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DYDemo YouProducer · 1h ago": 133.4 x 36 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song: Demo song: Night Bus Home": 296.1 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 656x728, 951x669

**/rooms/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/settings**
- `form.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (466x678-strip). Also at 360x374-larger, 951x669-strip, 360x374-simpler, 656x728-larger, 360x374, 752x835, 656x728-simpler, 832x384-larger, 474x524, 832x384, 832x384-simpler, 323x792, 656x728, 951x669
- `div.mt-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (466x678-strip). Also at 360x374-larger, 951x669-strip, 360x374-simpler, 656x728-larger, 360x374, 752x835, 656x728-simpler, 832x384-larger, 474x524, 832x384, 832x384-simpler, 323x792, 656x728, 951x669
- `form.flex.flex-col > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":ru:": 83.8 x 36 to press (466x678-strip). Also at 360x374-larger, 951x669-strip, 360x374-simpler, 656x728-larger, 360x374, 752x835, 656x728-simpler, 832x384-larger, 474x524, 832x384, 832x384-simpler, 323x792, 656x728, 951x669
- `section#other-websites > div.space-y-3 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (466x678-strip). Also at 360x374-larger, 951x669-strip, 360x374-simpler, 656x728-larger, 360x374, 752x835, 656x728-simpler, 832x384-larger, 474x524, 832x384, 832x384-simpler, 323x792, 656x728, 951x669
- `section.card.mt-8 > div.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (466x678-strip). Also at 360x374-larger, 951x669-strip, 360x374-simpler, 656x728-larger, 360x374, 752x835, 656x728-simpler, 832x384-larger, 474x524, 832x384, 832x384-simpler, 323x792, 656x728, 951x669
- and 4 more (report.json)

**/songs/701**
- `div.min-w-0.flex-1 > div.rounded-md.border > div.mt-2.flex > button.inline-flex.items-center` "AI": 37.6 x 36 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `header.flex.flex-col > div.min-w-0.flex-1 > p.flex.flex-wrap > a.link.font-medium` "@demo_creator": 101.9 x 15 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `form.mt-4.flex > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r9:": 83.8 x 36 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-3 > div.mt-5.flex > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- and 27 more (report.json)

**/songs/701/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DYDemo You": 84.8 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DCDemo Creator": 105.2 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/songs/701/family?add=1**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Porch Light": 173.3 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DYDemo You": 84.8 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DCDemo Creator": 105.2 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/songs/702**
- `div.min-w-0.space-y-8 > section.card.p-5 > details.group > summary.flex.cursor-pointer` "LyricsShowHide": 298 x 32 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-6.grid > aside.min-w-0.space-y-4 > p.inline-flex.items-center > a.link` "Fooled 39% of 23 listeners in ONUS Guess": 288 x 16 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.min-w-0.space-y-8 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "Make a lyric card": 184.2 x 36 to press (752x835). Also at 832x384, 656x728, 951x669

**/songs/702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DCDemo Creator": 105.2 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DCDemo Creator": 105.2 x 24 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669

**/songs/703**
- `section.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/songs/705**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384
- `div.min-w-0.space-y-8 > section.card.p-5 > ul.mt-4.flex > a.flex.items-center` "DLDemo Listener": 142.1 x 34 to press (323x792). Also at 656x728, 951x669, 360x374, 752x835, 474x524, 832x384

**/songs/706**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Treblo": 114.5 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `form.mt-3.flex > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":ra:": 78.4 x 36 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.space-y-4 > input#hook-00000000-0000-4000-8000-000000000706`: 298 x 16 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `div.min-w-0.space-y-8 > section.card.space-y-4 > div.flex.flex-wrap > button.rounded.px-3` "10 seconds": 100.4 x 36 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- and 4 more (report.json)

**/songs/707**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Udio": 104.6 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/songs/709**
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on SoundCloud": 154.3 x 20 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835

**/songs/new**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > label.flex.items-start > input.h-5.w-5`: 606 x 38 to press (752x835)

**/songs/new?tool=eleven_music**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `section.card.space-y-6 > div.space-y-6 > label.flex.cursor-pointer > input.h-5.w-5`: 606 x 38 to press (752x835)
- `form.mt-10.space-y-8 > section.card.space-y-6 > label.flex.items-start > input.h-5.w-5`: 606 x 38 to press (752x835)

**/songs/new?tool=human**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (474x524). Also at 832x384, 323x792, 656x728, 951x669, 360x374, 752x835
- `form.mt-10.space-y-8 > section.card.space-y-6 > label.flex.items-start > input.h-5.w-5`: 606 x 38 to press (752x835)

**/songs/new?tool=treblo**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > label.flex.items-start > input.h-5.w-5`: 606 x 38 to press (752x835)

**/songs/new?tool=udio**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384
- `form.mt-10.space-y-8 > section.card.space-y-6 > label.flex.items-start > input.h-5.w-5`: 606 x 38 to press (752x835)

**/swap**
- `div.flex.min-w-0 > div.min-w-0.flex-1 > h3.font-display.text-base > a.line-clamp-2` "Demo song: Porch Light": 230 x 22 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/swap?song=701**
- `div.flex.min-w-0 > div.min-w-0.flex-1 > h3.font-display.text-base > a.line-clamp-2` "Demo song: Porch Light": 230 x 22 to press (360x374). Also at 752x835, 323x792, 656x728, 951x669, 474x524, 832x384

**/u/demo_creator**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 57.2 x 27.6 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (656x728). Also at 951x669, 832x384, 752x835

**/u/demo_creator?tab=collaborators**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 57.2 x 27.6 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (656x728). Also at 951x669, 832x384, 752x835

**/u/demo_creator?tab=credits**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 236.2 x 27.6 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div#profile-panel > ul.divide-y.divide-ink-600 > li.flex.flex-wrap > a.text-sm.text-fg-subtle` "From a room": 79.1 x 20 to press (474x524). Also at 832x384, 360x374, 752x835, 323x792, 656x728, 951x669
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (832x384). Also at 752x835, 656x728, 951x669

**/u/demo_creator?tab=delivered**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 57.2 x 27.6 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.grid.gap-6 > div.min-w-0 > div.flex.items-center > a.min-w-0.truncate` "Demo request: delivered example": 210.9 x 20 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.card.card-hover > div.flex.items-center > div.flex.shrink-0 > a.hidden.items-center` "Comments on Demo song: Night Bus Home": 41.8 x 32 to press (656x728). Also at 951x669, 832x384, 752x835

**/u/demo_you**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div#profile-panel > section.card.mt-8 > div.flex.items-start > button.inline-flex.h-9` "Hide this card": 36 x 40 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you?tab=collaborators**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you?tab=playlists**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you?tab=posts**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo You": 155 x 26 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `ul.mx-auto.max-w-2xl > article.card.p-4 > footer.mt-4.flex > a.rounded-md.py-1` "Comments, 0": 41.8 x 34.6 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you?tab=videos**
- `section.card.relative > div.relative.px-5 > ul.mt-4.flex > a.inline-flex.items-center` "example.com": 130.1 x 30 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-4.flex > a.inline-flex.items-center` "Edit featured": 100.4 x 32 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you/followers**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/u/demo_you/following**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**/vault**
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**/vault?kind=stray_ad_lib**
- `ul.grid.gap-4 > li.card.flex > h3.mt-3.break-words > a.underline.underline-offset-4` "Demo song: Night Bus Home": 187.3 x 17 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669
- `ul.grid.gap-4 > li.card.flex > div.mt-auto.flex > a.link.text-sm` "Hear it at 2:25": 85.9 x 20 to press (360x374). Also at 752x835, 474x524, 832x384, 323x792, 656x728, 951x669

**11 pages: /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos, /u/demo_creator and more**
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (323x792). Also at 360x374, 656x728, 474x524, 752x835, 951x669, 832x384
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > button.inline-flex.items-center` "2 songs": 50 x 28 to press (323x792). Also at 360x374, 656x728, 474x524, 752x835, 951x669, 832x384

**12 pages: Listen, radio, more, Player, song, more, /songs/703, /radio/station, /radio/station?ch=featured and more**
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 28 x 28 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 323x792, 656x728, 951x669, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 474x524, 832x384, 656x728-larger, 692x717, 384x832, 616x816-half-vertical, 951x669-half-vertical, 360x374, 752x835, 728x656, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 360x840, 466x678, 656x728-half-vertical, 669x951-half-vertical

**22 pages: Listen, radio, Listen, radio, up next, Listen, radio, comments, /radio, /player, radio and more**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (678x466). Also at 616x816, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 323x792, 360x374, 656x728, 752x835, 951x669, 360x374-simpler, 669x951, 816x616, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 474x524, 832x384, 384x832, 656x728-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 656x728-simpler, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 360x840, 832x384-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 223.3 x 26 to press (678x466). Also at 616x816, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 323x792, 656x728, 951x669, 669x951, 816x616, 951x669-strip, 951x669-half-horizontal, 832x384, 384x832, 656x728-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 752x835, 656x728-simpler, 728x656, 616x816-flat-vertical, 951x669-flat-vertical, 360x374, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 360x840, 832x384-simpler, 466x678, 656x728-half-vertical, 669x951-half-vertical

**6 pages: /songs/706, /songs/707, /songs/708, /songs/701, /songs/702 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Treblo, open on Treblo": 127.5 x 26 to press (360x374). Also at 474x524, 752x835, 832x384, 323x792, 656x728, 951x669

**7 pages: /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos, /u/demo_you?tab=collaborators and more**
- `li.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "YouTube": 73.6 x 20 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**8 pages: /songs/703, /songs/706, /songs/707, /songs/708, /songs/701 and more**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DCDemo Creator": 138.7 x 34 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.min-w-0.space-y-8 > section.card.p-5 > div.flex.flex-wrap > a.link.text-sm` "See the whole family tree": 153.9 x 20 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835
- `div.mt-6.grid > aside.min-w-0.space-y-4 > section.card.p-4 > a.mt-1.block` "See all songs": 261 x 36 to press (323x792). Also at 656x728, 951x669, 474x524, 832x384, 360x374, 752x835

**8 pages: /u/demo_you/followers, /u/demo_you/following, /explore?tab=musicians, /explore?tab=genres&genre=Soul, /u/demo_you?tab=collaborators and more**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": 66.5 x 26 to press (323x792). Also at 360x374, 656x728, 752x835, 951x669, 474x524, 832x384

**9 pages: /u/demo_you, /u/demo_you?tab=posts, /u/demo_you?tab=playlists, /u/demo_you?tab=videos, /u/demo_creator and more**
- `div.relative.px-5 > ul.flex.flex-wrap > li.flex.max-w-full > a.inline-flex.items-center` "Challenge winner: Demo challenge: a road trip singalong": 135.7 x 28 to press (323x792). Also at 656x728, 474x524, 951x669, 832x384, 360x374, 752x835
- `div.container-onus.py-8 > div.mt-8 > div.mb-3.flex > a.min-w-0.truncate` "Demo song: Porch Light": 182.3 x 28 to press (323x792). Also at 656x728, 474x524, 951x669, 832x384, 360x374, 752x835
- `div.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 656x728, 474x524, 951x669, 832x384, 360x374, 752x835

**9 pages: Player, song, comments, /songs/703, /songs/705, /songs/706, /songs/707 and more**
- `div.card.mt-3 > form.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "At 0:00, add this moment": 94.4 x 36 to press (678x466). Also at 656x728-flat-vertical, 669x951-flat-vertical, 656x728, 951x669, 816x616, 669x951, 951x669-strip, 951x669-half-horizontal, 832x384, 692x717, 656x728-larger, 951x669-half-vertical, 752x835, 728x656, 656x728-simpler, 1080x792, 951x669-flat-vertical, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

**Library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 951x669-strip, 669x951, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical

**Library, song on**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 147.5 x 36 to press (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

**Listen, radio, comments**
- `div.card.mt-3 > form.flex.flex-col > div.flex.flex-wrap > button.inline-flex.select-none` "Comment": 93.9 x 36 to press (678x466). Also at 616x816, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 466x678, 360x840, 656x728-half-vertical, 669x951-half-vertical

**Listen, radio, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 360x840, 466x678, 656x728-half-vertical, 669x951-half-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 130.5 x 32 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728-larger, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 360x840, 466x678, 656x728-half-vertical, 669x951-half-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 384x832, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 832x384, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 832x384-simpler, 360x840, 466x678, 656x728-half-vertical, 669x951-half-vertical

**Listen, song on**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (616x816). Also at 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 656x728-half-vertical, 669x951-half-vertical

**Player, song**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (616x816). Also at 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 656x728-half-vertical, 669x951-half-vertical

**Player, song, comments**
- `div.card.mt-3 > form.flex.flex-col > div.flex.flex-wrap > button.inline-flex.select-none` "Comment": 93.9 x 36 to press (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 692x717, 656x728, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 360x374, 752x835, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

**Player, song, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 130.5 x 32 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (616x816). Also at 678x466, 466x678-strip, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

**Player, song, queue**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

**Player, song, queue closed again**
- `li.oa-row > button.oa-tap.oa-thin` "Move Demo song: Porch Light up": 38 x 48 to press (616x816). Also at 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 656x728-simpler, 616x816-flat-vertical, 1080x792, 951x669-flat-vertical, 752x835, 656x728-half-horizontal, 669x951-half-horizontal, 656x728-half-vertical, 669x951-half-vertical

**Signed out: /auth**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (360x374). Also at 656x728, 752x835, 832x384, 951x669, 323x792, 474x524

**Signed out: /auth?mode=signup**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (360x374). Also at 656x728, 752x835, 832x384, 951x669, 323x792, 474x524

**Signed out: /my-songs**
- `div.pass-body > form.mt-4 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (360x374). Also at 656x728, 752x835, 832x384, 951x669, 323x792, 474x524

**Trending, song on**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 550 x 20 to press (616x816). Also at 678x466, 466x678-strip, 360x374-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 951x669-strip, 360x374-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 384x832, 692x717, 656x728, 656x728-larger, 951x669, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384, 474x524, 656x728-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical, 752x835, 360x374, 323x792, 832x384-larger, 656x728-half-horizontal, 669x951-half-horizontal, 360x840-half-horizontal, 416x657, 466x678, 360x840, 832x384-simpler, 656x728-half-vertical, 669x951-half-vertical

### Name squeezed to a few letters (11)

**/inbox/demo_creator**
- `header.flex.items-center > a.flex.min-w-0 > span.min-w-0 > span.block.truncate` "Demo Creator": Only 24 px wide, so nearly all of it is dots (323x792)

**/radio/station**
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Paper Boats": Only 27 px wide, so nearly all of it is dots (323x792). Also at 360x374

**/radio/station?ch=featured**
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Porch Light": Only 30 px wide, so nearly all of it is dots (360x374)

**/settings**
- `ol.space-y-2 > li.flex.items-center > span.min-w-0.flex-1 > span.block.truncate` "Demo song: Porch Light": Only 33 px wide, so nearly all of it is dots (323x792)

**/songs/701**
- `a.flex.items-center > span.min-w-0.flex-1 > span.flex.min-w-0 > span.truncate` "Demo You": Only 17 px wide, so nearly all of it is dots (752x835). Also at 832x384

**/songs/709**
- `a.flex.items-center > span.min-w-0.flex-1 > span.flex.min-w-0 > span.truncate` "Demo Listener": Only 25 px wide, so nearly all of it is dots (832x384). Also at 752x835

**Community, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 17 px wide, so nearly all of it is dots (360x374-larger). Also at 360x374-simpler, 360x374, 360x840-half-horizontal, 360x840

**Explore, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 17 px wide, so nearly all of it is dots (360x374-larger). Also at 360x374-simpler, 360x374, 360x840-half-horizontal, 360x840

**Library, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 17 px wide, so nearly all of it is dots (360x374-larger). Also at 360x374-simpler, 360x374, 360x840-half-horizontal, 360x840

**Trending, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 17 px wide, so nearly all of it is dots (360x374-larger). Also at 360x374-simpler, 360x374, 360x840-half-horizontal, 360x840

**You, song on**
- `a.oa-open > span.min-w-0.flex-1 > span.truncate` "@demo_creator": Only 17 px wide, so nearly all of it is dots (360x374-larger). Also at 360x374-simpler, 360x374, 360x840-half-horizontal, 360x840

### Words wider than their button (2)

**/settings**
- `div.container-onus.py-12 > div.mx-auto.max-w-2xl > section.card.mt-8 > a.inline-flex.select-none` "Open the stream switch": The words are 206.4 wide in a button of 169.1 (656x728-larger). Also at 656x728

**Trending, song on**
- `span.oa-txt > span.inline-flex.shrink-0 > span.made-tag.made-tag-ai` "The artist's AI label: AI": The words are 13.4 wide in a button of 202 (616x816-half-vertical). Also at 616x816-flat-vertical

### Tab on the crease of a half-folded phone (3)

**/radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 308 from the left (616x816-half-vertical). Also at 656x728-half-vertical, 669x951-half-vertical

**Listen, radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 308 from the left (616x816-half-vertical). Also at 656x728-half-vertical, 669x951-half-vertical

**Listen, song on**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 308 from the left (616x816-half-vertical). Also at 656x728-half-vertical, 669x951-half-vertical

## Folding test: 36 of 36 held

- (flip): list, outside screen 474x524: the page did not load again
- (flip): list, outside screen 474x524: the same <audio> went from 1.0 to 1.8 s
- (flip): list, outside screen 474x524: "Demo song: Number 19" is 56 px from the window's top
- (flip): list, open again 360x840: the page did not load again
- (flip): list, open again 360x840: the same <audio> went from 2.3 to 3.0 s
- (flip): list, open again 360x840: "Demo song: Number 19" is 52 px from the window's top
- (flip): list, on its side 840x360: the page did not load again
- (flip): list, on its side 840x360: the same <audio> went from 3.9 to 4.6 s
- (flip): list, on its side 840x360: "Demo song: Number 19" is 52 px from the window's top
- (flip): comment, outside screen 474x524: the page did not load again
- (flip): comment, outside screen 474x524: the same <audio> went from 6.6 to 7.3 s
- (flip): comment, outside screen 474x524: the half-typed comment is still there
- (flip): comment, open again 360x840: the page did not load again
- (flip): comment, open again 360x840: the same <audio> went from 7.8 to 8.5 s
- (flip): comment, open again 360x840: the half-typed comment is still there
- (flip): comment, on its side 840x360: the page did not load again
- (flip): comment, on its side 840x360: the same <audio> went from 8.9 to 9.7 s
- (flip): comment, on its side 840x360: the half-typed comment is still there
- (fold): list, open 656x728: the page did not load again
- (fold): list, open 656x728: the same <audio> went from 1.2 to 1.9 s
- (fold): list, open 656x728: "Demo song: Number 19" is 42 px from the window's top
- (fold): list, closed again 360x840: the page did not load again
- (fold): list, closed again 360x840: the same <audio> went from 2.4 to 3.1 s
- (fold): list, closed again 360x840: "Demo song: Number 19" is 52 px from the window's top
- (fold): list, on its side 840x360: the page did not load again
- (fold): list, on its side 840x360: the same <audio> went from 3.9 to 4.6 s
- (fold): list, on its side 840x360: "Demo song: Number 19" is 52 px from the window's top
- (fold): comment, open 656x728: the page did not load again
- (fold): comment, open 656x728: the same <audio> went from 7.0 to 7.7 s
- (fold): comment, open 656x728: the half-typed comment is still there
- (fold): comment, closed again 360x840: the page did not load again
- (fold): comment, closed again 360x840: the same <audio> went from 8.1 to 8.9 s
- (fold): comment, closed again 360x840: the half-typed comment is still there
- (fold): comment, on its side 840x360: the page did not load again
- (fold): comment, on its side 840x360: the same <audio> went from 9.4 to 10.1 s
- (fold): comment, on its side 840x360: the half-typed comment is still there
