# The shapes the ONUS app has to fit

The app fills the window it gets, whatever the phone. Nothing in the code asks which phone it is: `src/app/shape.ts`
looks at the window and the fold and writes `data-shape`, `data-tabs`, `data-fold` and `data-crease` on `<html>`.
Regular phones (`data-shape="phone"`) look the way they always did.

Sizes in CSS px. Makers publish screen pixels only, so these are pixels divided by 3 (an estimate for Android; Apple's
are from its App Store screenshot sizes and WebKit's table). Checked December 24, 2026.

| Phone | Closed or outside | Open |
|---|---|---|
| Galaxy Z Fold8 Ultra | 360 x 840 | 752 x 835 |
| Galaxy Z Fold8 (wide) | 416 x 657 | 616 x 816 |
| Galaxy Z Fold7 | 360 x 840 | 656 x 728 |
| Galaxy Z Fold6 | 323 x 792 | 619 x 720 |
| Galaxy Z TriFold | 360 x 840 | about 1080 x 792 |
| Galaxy Z Flip8, Flip7 | about 474 x 524 | 360 x 840 |
| Galaxy Z Flip7 FE, Flip6 | about 360 x 374 | 360 x 880 |
| Pixel 11 Pro Fold | 360 x 781 | 692 x 717 |
| Razr Ultra 2026 | about 424 x 360 | 408 x 997 |
| iPhone Duo | 466 x 678 | 669 x 951 |

## Layout rules

| data-shape | Where it happens | What it looks like |
|---|---|---|
| `phone` | any phone upright, closed folds | as before |
| `mini` | a flip phone's outside screen | the player is art, name, play, next and like, in reach; five icon-only tabs; lists stay usable |
| `side` | a phone on its side | tabs in a narrow column on the side; player: art on one half, name and controls on the other |
| `wide` | open folds, tablets | the whole width is used: player beside the queue, up next or comments; lists and cards in two or more columns; reading text keeps a comfortable line length |

- Tabs sit at the bottom, or in a column on the side when `data-tabs="side"`.
- Half-folded like a laptop (`data-fold="half"`, `data-crease="horizontal"`): art above the crease, controls below it.
- Half-folded like a book (`half`, `vertical`) and open flat with two panes: the panes meet at the crease.
- No button, name or line of text sits on the crease while the phone is half-folded.
- Changing shape never draws a screen from scratch: same components, other styles. Text being typed, the scroll place, an open sheet and the song all stay.
- Every edge respects `env(safe-area-inset-*)`, each side on its own.
- Every control is at least 44 x 44 and reachable at every shape, also with Larger text and Simpler look.

## A song that plays in another site's player

Songs with no audio file on ONUS play in their own site's official player (`src/app/embed.ts`). It stands in the small player's place at every shape (`.oa-dock`, its height is `--oa-dock` on `.oa-app`), also on Listen and on `/player`. Never move it in the page, draw it twice or take it away for a moment: a frame that leaves the page goes silent and starts over. Hiding it with CSS is fine, it plays on.
