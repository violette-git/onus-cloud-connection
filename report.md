# App shapes check, run 1

Commit 527b86d2 on app-fold-screens.
**432 faults** (2062 counting every size) and 1492 warnings. 559 of 1826 looks were clean: 174 screens over 38 shapes, 141s in the slowest part.


How to read this: one line is one thing on one page, with the first size it went wrong at and the other sizes behind it. Sizes are width x height, then the fold or the display setting. Positions are px from the window's top left. `contact/` has every screen side by side (yellow names have faults), `screens/` has the player and the tabs at full size, `folding/` has the folding test. Faults fail the check. Warnings don't.

| Faults | Lines | Pages |
|---|---|---|
| Crashed or did not open | 2 | 2 |
| Bars: the app does not fill the window | 183 | 171 |
| Scrolls sideways | 74 | 23 |
| Player: a key is out of reach without scrolling | 31 | 7 |
| On the crease | 21 | 5 |
| Button, link or field cut off at the side | 33 | 17 |
| Behind the tabs or the small player at the end of the page | 56 | 11 |
| Could not be pressed | 1 | 1 |
| A song did not start | 1 | 1 |
| Text cut off | 30 | 15 |

| Warnings | Lines | Pages |
|---|---|---|
| Smaller than 40 x 40 to press | 1456 | 134 |
| Name squeezed to a few letters | 30 | 17 |
| Words wider than their button | 2 | 1 |
| Tab on the crease of a half-folded phone | 4 | 4 |

## Faults

### Crashed or did not open (2)

**Folding test (flip): stopped halfway**
- `page`: page.waitForFunction: Timeout 8000ms exceeded. (moving)

**Folding test (fold): stopped halfway**
- `page`: page.waitForFunction: Timeout 8000ms exceeded. (moving)

### Bars: the app does not fill the window (183)

**/**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/auth**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/auth?mode=signup**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/auth/app?code=demo**
- `div#root > div.oa-app` "Skip to content Back You One more tap Go back to the ONUS app to finis": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/auth/welcome**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/challenges**
- `div#root > div.oa-app` "Skip to content Back Explore WEEKLY CHALLENGES Make the song people as": The app is 560 x 1087.5 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/challenges/00000000-0000-4000-8000-000000003101**
- `div#root > div.oa-app` "Skip to content Back Explore Open for entries 4 days left Demo challen": The app is 560 x 1990 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/challenges/00000000-0000-4000-8000-000000003102**
- `div#root > div.oa-app` "Skip to content Back Explore Winners picked Demo challenge: a road tri": The app is 560 x 1679 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/challenges/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Explore Challenge not found It may still be a dra": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/chat**
- `div#root > div.oa-app` "Skip to content Back Community CHAT Chat rooms Talk with other AI musi": The app is 560 x 1130.8 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/chat/collabs**
- `div#root > div.oa-app` "Skip to content Back Community Collabs Demo room: find people to make ": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/chat/general**
- `div#root > div.oa-app` "Skip to content Back Community General Demo room: say hi, talk about m": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/chat/nope**
- `div#root > div.oa-app` "Skip to content Back Community That chat room was not found ALL CHAT R": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/collabs**
- `div#root > div.oa-app` "Skip to content Back Community COLLABS Find collaborators Looking-for ": The app is 560 x 2517 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs?role=mixer**
- `div#root > div.oa-app` "Skip to content Back Community COLLABS Find collaborators Looking-for ": The app is 560 x 2184.5 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs/00000000-0000-4000-8000-000000000401**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 24 Demo collab: need a ": The app is 560 x 1619 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs/00000000-0000-4000-8000-000000000403**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 24 Demo collab: alto vo": The app is 560 x 1791 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs/00000000-0000-4000-8000-000000000403/edit**
- `div#root > div.oa-app` "Skip to content Back Community EDIT COLLAB Edit your collab A collab (": The app is 560 x 2111 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs/00000000-0000-4000-8000-000000000404**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 23 Demo collab: startin": The app is 560 x 1541 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/collabs/new**
- `div#root > div.oa-app` "Skip to content Back Community NEW COLLAB Start a collab A collab (sho": The app is 560 x 2111 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/community**
- `div#root > div.oa-app` "Skip to content Community Chat rooms General 58m ago Demo You: Demo re": The app is 560 x 1013.7 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/copyright**
- `div#root > div.oa-app` "Skip to content Back You ONUS Copyright Last updated December 22, 2026": The app is 560 x 1900 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/curators**
- `div#root > div.oa-app` "Skip to content Back Explore CURATORS Get picked for the radio Artists": The app is 560 x 1606.5 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/detective**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Guess the hidden prompt ": The app is 560 x 730 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective?status=revealed**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Guess the hidden prompt ": The app is 560 x 770 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective/00000000-0000-4000-8000-000000001801**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Demo case: guess my lo-f": The app is 560 x 1207 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective/00000000-0000-4000-8000-000000001802**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Demo case: revealed exam": The app is 560 x 1206 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective/00000000-0000-4000-8000-000000001803**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Demo case: my own case D": The app is 560 x 927 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Explore Case not found It may have been removed, ": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/detective/new**
- `div#root > div.oa-app` "Skip to content Back Explore PROMPT DETECTIVE Open a case Share a song": The app is 560 x 1714 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/explore**
- `div#root > div.oa-app` "Skip to content Explore Songs, people, genres Trending See all : Trend": The app is 560 x 1825.3 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/explore?tab=genres**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 650 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=genres&genre=Pop**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 1234 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/explore?tab=genres&genre=Soul**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 1170 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=musicians**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 1166 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=musicians&open=collabs**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 1198 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/explore?tab=new**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 1306 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=new&made_with=treblo**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 754 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/explore?tab=new&made=human**
- `div#root > div.oa-app` "Skip to content Back Explore EXPLORE Songs and musicians on ONUS Liste": The app is 560 x 794 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/explore?tab=trending**
- `div#root > div.oa-app` "Skip to content Back Explore Trending Play Shuffle off 1 Demo song: Ni": The app is 560 x 670 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/feed**
- `div#root > div.oa-app` "Skip to content Back Community HOME Welcome back, Demo You ADD A SONG ": The app is 560 x 2082 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/find**
- `div#root > div.oa-app` "Skip to content Back Community FIND PEOPLE Find collaborators Search m": The app is 560 x 2281.3 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/find?role=vocalist&available=1**
- `div#root > div.oa-app` "Skip to content Back Community FIND PEOPLE Find collaborators Search m": The app is 560 x 1906.3 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/forum**
- `div#root > div.oa-app` "Skip to content Back Community FORUM Talk shop with AI musicians Ask f": The app is 560 x 702 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/forum?category=feedback**
- `div#root > div.oa-app` "Skip to content Back Community FORUM Talk shop with AI musicians Ask f": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/forum/00000000-0000-4000-8000-000000001301**
- `div#root > div.oa-app` "Skip to content Back Community Prompts 2 replies · last activity 22m a": The app is 560 x 1269.5 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669
- `div#root > div.oa-app` "Skip to content Back Community Prompts 2 replies · last activity 21m a": The app is 560 x 1269.5 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835

**/forum/new**
- `div#root > div.oa-app` "Skip to content Back Community FORUM Start a topic Be specific. A clea": The app is 560 x 1222 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/guess**
- `div#root > div.oa-app` "Skip to content Back Explore PLAY · ONUS GUESS AI, AI+Human, Human+AI ": The app is 560 x 1707 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/help**
- `div#root > div.oa-app` "Skip to content Back You HELP How ONUS works Short, plain answers. Eac": The app is 560 x 8774 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/inbox**
- `div#root > div.oa-app` "Skip to content Back You INBOX Messages Private conversations with req": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/inbox/demo_creator**
- `div#root > div.oa-app` "Skip to content Back You DC Demo Creator @demo_creator Report Dec 23 D": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/library**
- `div#root > div.oa-app` "Skip to content Library Liked songs 0 songs. Every like lands here. De": The app is 560 x 683.6 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/liked**
- `div#root > div.oa-app` "Skip to content Back Library Liked songs No likes yet. Press the heart": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/lineups**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Help pick the keeper A creato": The app is 560 x 842 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/lineups?status=closed**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Help pick the keeper A creato": The app is 560 x 750 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001601**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Demo lineup: which take of Po": The app is 560 x 1640 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001602**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Demo lineup: closed example D": The app is 560 x 1874 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001603**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Demo lineup: my own lineup DY": The app is 560 x 1314 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/lineups/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Explore Lineup not found It may have been removed": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/lineups/new**
- `div#root > div.oa-app` "Skip to content Back Explore TAKE LINEUP Start a lineup Add 2 to 4 tak": The app is 560 x 1984 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/make**
- `div#root > div.oa-app` "Skip to content Back Community MAKE Make songs with other people Pick ": The app is 560 x 1262 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/me/song-files**
- `div#root > div.oa-app` "Skip to content Back You ONUS APP Add song files Add the audio files f": The app is 560 x 842 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/my-songs**
- `div#root > div.oa-app` "Skip to content Back Library Your songs Play Shuffle off Demo song: Po": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/notifications**
- `div#root > div.oa-app` "Skip to content Back You NOTIFICATIONS What is new Follows, likes, com": The app is 560 x 2110 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/play**
- `div#root > div.oa-app` "Skip to content Back Explore PLAY Listen, vote and guess Small ways to": The app is 560 x 1250 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/played**
- `div#root > div.oa-app` "Skip to content Back Library Played lately Nothing yet. Play a song an": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/player**
- `div#root > div.oa-app` "Skip to content NOW PLAYING On the radio ONUS Experimental Heavy Beats": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/player, radio**
- `div#root > div.oa-app` "Skip to content NOW PLAYING On the radio ONUS Experimental Heavy Beats": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Now playing On the radio ONUS Experimental Heavy Beats": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**/playlists/00000000-0000-4000-8000-000000001101**
- `div#root > div.oa-app` "Skip to content Back Library PLAYLIST Demo playlist: late night DY Dem": The app is 560 x 670 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/playlists/00000000-0000-4000-8000-000000001102**
- `div#root > div.oa-app` "Skip to content Back Library PLAYLIST Demo playlist: empty DY Demo You": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/posts/00000000-0000-4000-8000-000000000801**
- `div#root > div.oa-app` "Skip to content Back Community DC Demo Creator @demo_creator · Dec 24,": The app is 560 x 907 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/privacy**
- `div#root > div.oa-app` "Skip to content Back You ONUS Privacy Last updated December 24, 2026 W": The app is 560 x 3478 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/radio**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 951x669, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**/radio?ch=heavy**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/radio?ch=human**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 506 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/radio?ch=nope**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 506 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/radio?ch=picks**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 506 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/radio/station**
- `div#root > div.oa-app` "Skip to content Back Listen ONUS RADIO / ON AIR / 24/7 SHARED CLOCK ON": The app is 560 x 4357.9 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPES Prompt recipes A recipe ": The app is 560 x 1160 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/recipes?q=zzzzqq**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPES Prompt recipes A recipe ": The app is 560 x 763.1 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/recipes?sort=mine**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPES Prompt recipes A recipe ": The app is 560 x 834 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/recipes?sort=used**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPES Prompt recipes A recipe ": The app is 560 x 1026 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/recipes/00000000-0000-4000-8000-000000003101**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPE Demo recipe: Porch light ": The app is 560 x 1694 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/00000000-0000-4000-8000-000000003101?edit=1**
- `div#root > div.oa-app` "Skip to content Back Community Edit your recipe Fill in every field un": The app is 560 x 1441 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/00000000-0000-4000-8000-000000003102**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPE Demo recipe: Night bus fo": The app is 560 x 1696 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/00000000-0000-4000-8000-000000003103**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RECIPE Demo recipe: Paper lanter": The app is 560 x 1312 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Community Recipe not found It may have been remov": The app is 560 x 669 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/new**
- `div#root > div.oa-app` "Skip to content Back Community NEW RECIPE Share a prompt recipe Write ": The app is 560 x 1563 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/recipes/new?song=00000000-0000-4000-8000-000000000701**
- `div#root > div.oa-app` "Skip to content Back Community NEW RECIPE Share a prompt recipe Write ": The app is 560 x 1563 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/relays**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Prompt relays A word game ": The app is 560 x 782 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/relays?status=finished**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Prompt relays A word game ": The app is 560 x 766 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/relays?status=revealed**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Prompt relays A word game ": The app is 560 x 788 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/relays/00000000-0000-4000-8000-000000003201**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Adding pieces Demo relay: ": The app is 560 x 1516 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/relays/00000000-0000-4000-8000-000000003202**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Revealed Demo relay: rooft": The app is 560 x 1662 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/relays/00000000-0000-4000-8000-000000003203**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Making the song Demo relay": The app is 560 x 1466 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/relays/00000000-0000-4000-8000-000000003204**
- `div#root > div.oa-app` "Skip to content Back Community PROMPT RELAY Adding pieces Demo relay: ": The app is 560 x 1254 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/relays/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Community Relay not found It may have been remove": The app is 560 x 468 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/relays/new**
- `div#root > div.oa-app` "Skip to content Back Community NEW RELAY Start a prompt relay Pick a n": The app is 560 x 1303 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/requests**
- `div#root > div.oa-app` "Skip to content Back Community REQUEST BOARD Songs people want made Fa": The app is 560 x 2724.5 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/requests/00000000-0000-4000-8000-000000000101**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 24 Demo request: a birt": The app is 560 x 2593 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/requests/00000000-0000-4000-8000-000000000102**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 23 Demo request: first ": The app is 560 x 2393 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/requests/00000000-0000-4000-8000-000000000103**
- `div#root > div.oa-app` "Skip to content Back Community Open Posted Dec 23 Demo request: team l": The app is 560 x 1975 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/requests/00000000-0000-4000-8000-000000000104**
- `div#root > div.oa-app` "Skip to content Back Community Delivered Posted Dec 23 Demo request: d": The app is 560 x 2647 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/requests/new**
- `div#root > div.oa-app` "Skip to content Back Community NEW REQUEST Request a song Describe the": The app is 560 x 1653 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/reset**
- `div#root > div.oa-app` "Skip to content Back You Choose a new password For demo@example.com Ne": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/rooms**
- `div#root > div.oa-app` "Skip to content Back Community COLLAB ROOMS Rooms A room is a song in ": The app is 560 x 892.5 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/rooms/00000000-0000-4000-8000-000000004101**
- `div#root > div.oa-app` "Skip to content Back Community Open Demo room: Porch Light needs a rea": The app is 560 x 2300 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/rooms/00000000-0000-4000-8000-000000004102**
- `div#root > div.oa-app` "Skip to content Back Community Open Demo room: Night Bus Home remix ki": The app is 560 x 1620 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/rooms/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Community Room not found It may have been deleted": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/rooms/new**
- `div#root > div.oa-app` "Skip to content Back Community NEW ROOM Open a room Say what your song": The app is 560 x 1099 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/sealed/abc**
- `div#root > div.oa-app` "Skip to content Back Library This link does not work It may be cut sho": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/sealed/demoLockedToken00000000000000000000000000002**
- `div#root > div.oa-app` "Skip to content Back Library SEALED A song for Demo Nephew, from Demo ": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/sealed/demoMissingToken000000000000000000000000000009**
- `div#root > div.oa-app` "Skip to content Back Library This link does not work It may be cut sho": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/sealed/demoOpenToken0000000000000000000000000000001**
- `div#root > div.oa-app` "Skip to content Back Library SEALED A song for Demo Friend Demo You ma": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/seals**
- `div#root > div.oa-app` "Skip to content Back Library SEALED SONGS Songs you sealed as gifts A ": The app is 560 x 1733 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/seals/00000000-0000-4000-8000-000000002002/edit**
- `div#root > div.oa-app` "Skip to content Back Library SEALED SONG Edit the sealed song for Demo": The app is 560 x 1826 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/seals/11111111-2222-4333-8444-555555555555/edit**
- `div#root > div.oa-app` "Skip to content Back Library Sealed song not found It may have been re": The app is 560 x 468 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/seals/new**
- `div#root > div.oa-app` "Skip to content Back Library SEALED SONG Seal a song as a gift Wrap a ": The app is 560 x 1858 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/seals/new?song=00000000-0000-4000-8000-000000000701**
- `div#root > div.oa-app` "Skip to content Back Library SEALED SONG Seal a song as a gift Wrap a ": The app is 560 x 1890 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/search?q=demo**
- `div#root > div.oa-app` "Skip to content Back Explore SEARCH People DY Demo You @demo_you DC De": The app is 560 x 1145.4 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/settings**
- `div#root > div.oa-app` "Skip to content Back You SETTINGS Your account Signed in as demo@examp": The app is 560 x 8294 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 656x728-larger, 832x384, 832x384-larger, 656x728
- `div#root > div.oa-app` "Skip to content Back You Settings Your account Signed in as demo@examp": The app is 560 x 8294 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**/songs/00000000-0000-4000-8000-000000000701**
- `div#root > div.oa-app` "Skip to content Back Explore Suno v5.5 Demo song: Porch Light DY Demo ": The app is 560 x 6855.3 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/songs/00000000-0000-4000-8000-000000000701/family**
- `div#root > div.oa-app` "Skip to content Back Explore FAMILY TREE Demo song: Porch Light A fami": The app is 560 x 1690 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/songs/00000000-0000-4000-8000-000000000701/family?add=1**
- `div#root > div.oa-app` "Skip to content Back Explore FAMILY TREE Demo song: Porch Light A fami": The app is 560 x 2561 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/songs/00000000-0000-4000-8000-000000000702**
- `div#root > div.oa-app` "Skip to content Back Explore Suno v4.5+ AI Demo song: Night Bus Home E": The app is 560 x 2954.9 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/songs/00000000-0000-4000-8000-000000000702/family**
- `div#root > div.oa-app` "Skip to content Back Explore FAMILY TREE Demo song: Night Bus Home A f": The app is 560 x 1246 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/songs/00000000-0000-4000-8000-000000000703**
- `div#root > div.oa-app` "Skip to content Back Explore Suno Demo song: Paper Boats DC Demo Creat": The app is 560 x 2521 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/songs/00000000-0000-4000-8000-000000000705**
- `div#root > div.oa-app` "Skip to content Back Explore Suno Demo song: backed birthday song DC D": The app is 560 x 2471 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/songs/00000000-0000-4000-8000-000000000706**
- `div#root > div.oa-app` "Skip to content Back Explore Treblo v2 AI+Human Demo song: Treblo Tide": The app is 560 x 4728 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/songs/00000000-0000-4000-8000-000000000707**
- `div#root > div.oa-app` "Skip to content Back Explore D Udio AI Demo song: Udio Glass Harbor DC": The app is 560 x 2267 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/songs/00000000-0000-4000-8000-000000000708**
- `div#root > div.oa-app` "Skip to content Back Explore Eleven Music v1 AI Demo song: Eleven Orch": The app is 560 x 2307 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/songs/00000000-0000-4000-8000-000000000709**
- `div#root > div.oa-app` "Skip to content Back Explore Human Demo song: Porch Session Take Two D": The app is 560 x 2311 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/songs/11111111-2222-4333-8444-555555555555**
- `div#root > div.oa-app` "Skip to content Back Explore Song not found It may have been removed, ": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/songs/new**
- `div#root > div.oa-app` "Skip to content Back Explore SONGS Add a song Share a song you made wi": The app is 560 x 3670 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/songs/new?tool=eleven_music**
- `div#root > div.oa-app` "Skip to content Back Explore SONGS Add a song Share a song you made wi": The app is 560 x 3934 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/songs/new?tool=human**
- `div#root > div.oa-app` "Skip to content Back Explore SONGS Add a song Share a song you made wi": The app is 560 x 3734 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 656x728, 752x835, 832x384

**/songs/new?tool=treblo**
- `div#root > div.oa-app` "Skip to content Back Explore SONGS Add a song Share a song you made wi": The app is 560 x 3772 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/songs/new?tool=udio**
- `div#root > div.oa-app` "Skip to content Back Explore SONGS Add a song Share a song you made wi": The app is 560 x 3534 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**/terms**
- `div#root > div.oa-app` "Skip to content Back You ONUS Terms Last updated December 22, 2026 Wha": The app is 560 x 2538 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728, 832x384, 951x669

**/this-page-does-not-exist**
- `div#root > div.oa-app` "Skip to content Back Listen 404 ERROR 404 / OFF THE AIR This page took": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/u/demo_creator**
- `div#root > div.oa-app` "Skip to content Back Community DC FOLLOWING MESSAGE SHARE FLYER @DEMO.": The app is 560 x 2119 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=collaborators**
- `div#root > div.oa-app` "Skip to content Back Community DC FOLLOWING MESSAGE SHARE FLYER @DEMO.": The app is 560 x 2205 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=credits**
- `div#root > div.oa-app` "Skip to content Back Community DC FOLLOWING MESSAGE SHARE FLYER @DEMO.": The app is 560 x 1923 at 48 from the left in a window of 656 x 728 (656x728). Also at 752x835, 832x384, 951x669

**/u/demo_creator?tab=delivered**
- `div#root > div.oa-app` "Skip to content Back Community DC FOLLOWING MESSAGE SHARE FLYER @DEMO.": The app is 560 x 2024 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_newcomer?tab=collaborators**
- `div#root > div.oa-app` "Skip to content Back Community DN FOLLOW MESSAGE SHARE FLYER Demo Newc": The app is 560 x 1000 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you**
- `div#root > div.oa-app` "Skip to content Back Community DY EDIT PROFILE SHARE FLYER @DEMO.YOU O": The app is 560 x 2547.9 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you?tab=collaborators**
- `div#root > div.oa-app` "Skip to content Back Community DY EDIT PROFILE SHARE FLYER @DEMO.YOU O": The app is 560 x 2519.9 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you?tab=playlists**
- `div#root > div.oa-app` "Skip to content Back Community DY EDIT PROFILE SHARE FLYER @DEMO.YOU O": The app is 560 x 2301.9 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you?tab=posts**
- `div#root > div.oa-app` "Skip to content Back Community DY EDIT PROFILE SHARE FLYER @DEMO.YOU O": The app is 560 x 2320.9 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you?tab=videos**
- `div#root > div.oa-app` "Skip to content Back Community DY EDIT PROFILE SHARE FLYER @DEMO.YOU O": The app is 560 x 3320.6 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you/followers**
- `div#root > div.oa-app` "Skip to content Back Community Followers @demo_you Followers2 Followin": The app is 560 x 594 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you/following**
- `div#root > div.oa-app` "Skip to content Back Community Following @demo_you Followers2 Followin": The app is 560 x 594 at 136 from the left in a window of 832 x 384 (832x384). Also at 656x728, 752x835, 951x669

**/vault**
- `div#root > div.oa-app` "Skip to content Back Explore HAPPY ACCIDENT VAULT The best surprises M": The app is 560 x 891 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/vault?kind=stray_ad_lib**
- `div#root > div.oa-app` "Skip to content Back Explore HAPPY ACCIDENT VAULT The best surprises M": The app is 560 x 923 at 195.5 from the left in a window of 951 x 669 (951x669). Also at 752x835, 832x384, 656x728

**/you**
- `div#root > div.oa-app` "Skip to content You DY Demo You See your page the way others do Notifi": The app is 560 x 1034 at 136 from the left in a window of 832 x 384 (832x384). Also at 951x669, 656x728, 752x835

**Community**
- `div#root > div.oa-app` "Skip to content Community Chat rooms General 57m ago Demo You: Demo re": The app is 560 x 1013.7 at 96 from the left in a window of 752 x 835 (752x835). Also at 832x384, 678x466, 656x728-larger, 616x816, 656x728-simpler, 816x616, 669x951, 656x728, 951x669, 832x384-larger, 692x717, 728x656, 1080x792, 832x384-simpler
- `div#root > div.oa-app` "Skip to content Community Chat rooms General 58m ago Demo You: Demo re": The app is 560 x 1013.7 at 48 from the left in a window of 656 x 728 (656x728-half-horizontal). Also at 669x951-half-horizontal, 656x728-half-vertical, 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-horizontal, 951x669-half-horizontal, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Community, song on**
- `div#root > div.oa-app` "Skip to content Community Chat rooms General 58m ago Demo You: Demo re": The app is 560 x 1013.7 at 48 from the left in a window of 656 x 728 (656x728-half-horizontal). Also at 669x951-half-horizontal, 656x728-half-vertical, 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Community Chat rooms General 57m ago Demo You: Demo re": The app is 560 x 1013.7 at 96 from the left in a window of 752 x 835 (752x835). Also at 832x384, 678x466, 616x816, 656x728-larger, 656x728, 951x669, 692x717, 832x384-larger, 728x656, 1080x792, 832x384-simpler

**Explore**
- `div#root > div.oa-app` "Skip to content Explore Songs, people, genres Trending See all : Trend": The app is 560 x 1825.3 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical

**Explore, song on**
- `div#root > div.oa-app` "Skip to content Explore Songs, people, genres Trending See all : Trend": The app is 560 x 1825.3 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Library**
- `div#root > div.oa-app` "Skip to content Library Liked songs 0 songs. Every like lands here. De": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Library, song on**
- `div#root > div.oa-app` "Skip to content Library Liked songs 0 songs. Every like lands here. De": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Listen, radio**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 656x728-larger, 616x816, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Listen, radio, comments**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 656x728-larger, 678x466, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Listen, radio, more**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Listen, radio, up next**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 616x816, 678x466, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 669x951, 816x616, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Listen, song on**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Make sheet**
- `div#root > div.oa-app` "Skip to content LISTEN ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.oa-app` "Skip to content Listen ONUS SOCIAL Radio Songs ONUS Experimental Heavy": The app is 560 x 728 at 48 from the left in a window of 656 x 728 (656x728-simpler). Also at 832x384-simpler

**Player, song**
- `div#root > div.oa-app` "Skip to content Back Explore Trending Play Shuffle off 1 Demo song: Ni": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**Trending, song on**
- `div#root > div.oa-app` "Skip to content Back Explore Trending Play Shuffle off 1 Demo song: Ni": The app is 560 x 835 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 951x669, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

**You**
- `div#root > div.oa-app` "Skip to content You DY Demo You See your page the way others do Notifi": The app is 560 x 1034 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical

**You, song on**
- `div#root > div.oa-app` "Skip to content You DY Demo You See your page the way others do Notifi": The app is 560 x 1034 at 96 from the left in a window of 752 x 835 (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Scrolls sideways (74)

**/challenges**
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover` "Open for entries 4 days left Demo challenge: a first dance song Demo b": The page is 368 wide in a window of 360: this reaches 363.7 (360x374)
- `div#root > div.pointer-events-none.fixed`: The page is 368 wide in a window of 360: this reaches 368 (360x374)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > div.flex.flex-wrap` "Open for entries 4 days left": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > h3.mt-3.text-lg` "Demo challenge: a first dance song": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)
- `div#challenges-panel > ul.grid.gap-4 > li.card.card-hover > p.line-clamp-3.text-sm` "Demo brief. A slow, warm song for a first dance at a small wedding. So": The page is 369 wide in a window of 323: this reaches 342.7 (323x792)

**/explore?tab=genres&genre=Soul**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.space-y-10 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/explore?tab=musicians**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by availability": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by genre": The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524, 323x792
- `div#root > div.pointer-events-none.fixed`: The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/explore?tab=musicians&open=collabs**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by availability": The page is 346 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6` "Filter musicians by genre": The page is 346 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#root > div.pointer-events-none.fixed`: The page is 368 wide in a window of 360: this reaches 368 (360x374). Also at 474x524
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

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

**/lineups/00000000-0000-4000-8000-000000001601**
- `div.grid.gap-6 > div.card.space-y-4 > div.flex.items-center > h3.min-w-0.flex-1` "Take A": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take A": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/lineups/00000000-0000-4000-8000-000000001602**
- `div.grid.gap-6 > div.card.space-y-3 > div.flex.items-center > h3.min-w-0.flex-1` "Take 2: Demo label: brighter": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take 2: Demo label: brighter": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/lineups/00000000-0000-4000-8000-000000001603**
- `div.grid.gap-6 > div.card.space-y-3 > div.flex.items-center > h4.min-w-0.flex-1` "Take 1: Demo label: first try": The page is 399 wide in a window of 360: this reaches 382.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.truncate` "Take 1": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792
- `div.bg-ink-850 > button.group.flex > span.min-w-0.flex-1 > span.block.text-xs` "Press play to load the Suno player": The page is 399 wide in a window of 360: this reaches 365.1 (360x374). Also at 323x792

**/me/song-files**
- `div.flex.flex-col > ul.mt-3.grid > li.card.flex > span.inline-flex.items-center` "No file yet": The page is 360 wide in a window of 323: this reaches 347.4 (323x792)
- `div#root > div.pointer-events-none.fixed`: The page is 360 wide in a window of 323: this reaches 360 (323x792)

**/radio/station**
- `main#main > div.container-onus.py-12 > section.mt-8 > div.radio-channels.-mx-6` "ONUS Radio LIVE Everything sent to ONUS, all day. Shows change by the ": The page is 482 wide in a window of 474: this reaches 482 (474x524). Also at 360x374, 323x792
- `div#root > div.pointer-events-none.fixed`: The page is 482 wide in a window of 474: this reaches 482 (474x524). Also at 360x374, 323x792

**/requests**
- `main#main > div.container-onus.py-12 > div.mt-10.flex > div.no-scrollbar.-mx-6` "Filter by genre": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#root > div.pointer-events-none.fixed`: The page is 332 wide in a window of 323: this reaches 332 (323x792). Also at 360x374, 474x524

**/requests/00000000-0000-4000-8000-000000000102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": The page is 357 wide in a window of 323: this reaches 357.2 (323x792)
- `div#root > div.pointer-events-none.fixed`: The page is 357 wide in a window of 323: this reaches 357 (323x792)

**/requests/00000000-0000-4000-8000-000000000103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": The page is 357 wide in a window of 323: this reaches 357.2 (323x792)
- `div#root > div.pointer-events-none.fixed`: The page is 357 wide in a window of 323: this reaches 357 (323x792)

**/songs/00000000-0000-4000-8000-000000000701/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `div#root > div.pointer-events-none.fixed`: The page is 952 wide in a window of 656: this reaches 952 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "Answer it in Waiting for you, above.": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": The page is 651 wide in a window of 323: this reaches 352.4 (323x792)

**/songs/00000000-0000-4000-8000-000000000701/family?add=1**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `div#root > div.pointer-events-none.fixed`: The page is 952 wide in a window of 656: this reaches 952 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "Answer it in Waiting for you, above.": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": The page is 651 wide in a window of 323: this reaches 352.4 (323x792)

**/songs/00000000-0000-4000-8000-000000000702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": The page is 952 wide in a window of 656: this reaches 952.3 (656x728). Also at 752x835, 832x384, 951x669
- `div#root > div.pointer-events-none.fixed`: The page is 952 wide in a window of 656: this reaches 952 (656x728). Also at 752x835, 832x384, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "this song is a remix of Demo song: Porch Light. Only the two creators ": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex` "CONFIRM LINK DECLINE": The page is 651 wide in a window of 360: this reaches 634.3 (360x374). Also at 474x524, 323x792

**/u/demo_you?tab=collaborators**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `ul.grid.gap-4 > div.card.flex > div.mt-3.text-sm > span.block.text-xs` "Last time Dec 24": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div#profile-panel > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/followers**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/u/demo_you/following**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > p.mt-3.line-clamp-2` "Demo profile used only for local checks.": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)
- `div.mt-6 > ul.grid.gap-4 > div.card.flex > div.mt-auto.flex` "Taking requests Open to collabs Soul Lo-fi House": The page is 346 wide in a window of 323: this reaches 328.9 (323x792)

**/vault**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#root > div.pointer-events-none.fixed`: The page is 332 wide in a window of 323: this reaches 332 (323x792). Also at 360x374, 474x524

**/vault?kind=stray_ad_lib**
- `main#main > div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6` "Kind of surprise": The page is 332 wide in a window of 323: this reaches 331 (323x792). Also at 360x374, 474x524
- `div#root > div.pointer-events-none.fixed`: The page is 332 wide in a window of 323: this reaches 332 (323x792). Also at 360x374, 474x524

### Player: a key is out of reach without scrolling (31)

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
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler

**Listen, song on**
- `div.oa-keys > button.oa-key` "Liked, 1 like": It sits at 9,399.7 to 65,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": It sits at 67,399.7 to 123,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": It sits at 132,395.7 to 228,453.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": It sits at 237,399.7 to 293,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": It sits at 295,399.7 to 351,449.7, outside the window of 360 x 374 until someone scrolls (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

**Player, song**
- `div#root > div.oa-app` "Skip to content Back Explore Trending Play Shuffle off 1 Demo song: Ni": There is no play button on the player (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### On the crease (21)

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
- `div.oa-scale > button` "ONUS": It sits at 263,60 to 393,106, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": It sits at 64,454 to 428.6,496, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-keys > button.oa-go` "Tune in": It sits at 280,578 to 376,648, on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 656x728-flat-vertical, 669x951-flat-vertical, 616x816-half-vertical, 951x669-half-vertical, 616x816-flat-vertical, 951x669-flat-vertical

**Player, song**
- `li.oa-row > button.oa-main` "Play Demo song with a deliberately long title to test how rows truncat": It sits at 64,362 to 556,426, on the crease at 364 from the top (656x728-half-horizontal). Also at 360x840-half-horizontal, 616x816-half-horizontal
- `li.oa-row > button.oa-tap` "More for Demo song with a deliberately long title to test how rows tru": It sits at 556,370 to 604,418, on the crease at 364 from the top (656x728-half-horizontal). Also at 360x840-half-horizontal, 616x816-half-horizontal
- `li.oa-row > button.oa-main` "Play Demo song: Porch Light by demo_you": It sits at 64,298 to 556,362, on the crease at 364 from the top (656x728-half-horizontal). Also at 951x669-half-horizontal
- `li.oa-row > button.oa-main` "Play Demo song: backed birthday song by demo_creator": It sits at 70.5,426 to 562.5,490, on the crease at 475.5 from the top (669x951-half-horizontal)
- `li.oa-row > button.oa-tap` "More for Demo song: backed birthday song": It sits at 562.5,434 to 610.5,482, on the crease at 475.5 from the top (669x951-half-horizontal)
- `li.oa-row > button.oa-tap` "More for Demo song: Porch Light": It sits at 703.5,306 to 751.5,354, on the crease at 334.5 from the top (951x669-half-horizontal)

### Button, link or field cut off at the side (33)

**/challenges**
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": It sits at 37,1160.2 to 342.7,1180.2, and the window is 323 wide (323x792)

**/explore?tab=genres&genre=Soul**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,1061.4 to 328.9,1097.4, and the window is 323 wide (323x792)

**/explore?tab=musicians**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": It sits at 224.7,659.4 to 328.9,695.4, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,947.4 to 328.9,983.4, and the window is 323 wide (323x792)
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo You": It sits at 85,1137.4 to 328.9,1163.4, and the window is 323 wide (323x792)

**/explore?tab=musicians&open=collabs**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": It sits at 224.7,659.4 to 328.9,695.4, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,821.4 to 328.9,857.4, and the window is 323 wide (323x792)
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo You": It sits at 85,1011.4 to 328.9,1037.4, and the window is 323 wide (323x792)

**/feed**
- `li.card.flex > div.min-w-0.flex-1 > p.truncate.text-xs > a` "Demo challenge: a road trip singalong": It sits at 160.8,658 to 360.4,672, and ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > p.truncate.text-xs cuts it at 97 to 331 (360x374). Also at 832x384, 951x669, 323x792, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001601**
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take A (loads the Suno player)": It sits at 34,865.7 to 381.1,953.7, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,964.7 to 365.1,984.7, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take B (loads the Suno player)": It sits at 34,1186.7 to 381.1,1274.7, and the window is 360 wide (360x374). Also at 323x792

**/lineups/00000000-0000-4000-8000-000000001602**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 2: Demo label: brighter (loads the Suno player)": It sits at 34,1434.5 to 381.1,1522.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,1533.5 to 365.1,1553.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 3 (loads the Suno player)": It sits at 34,1683.5 to 381.1,1771.5, and the window is 360 wide (360x374). Also at 323x792

**/lineups/00000000-0000-4000-8000-000000001603**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 1 (loads the Suno player)": It sits at 34,898.5 to 381.1,986.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": It sits at 256.7,997.5 to 365.1,1017.5, and the window is 360 wide (360x374). Also at 323x792
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.bg-ink-850 > button.group.flex` "Play Take 2 (loads the Suno player)": It sits at 34,1147.5 to 381.1,1235.5, and the window is 360 wide (360x374). Also at 323x792

**/radio/station**
- `section.card.relative > div.mt-3.flex > p.min-w-0.truncate > a.text-fg-soft` "Demo Creator": It sits at 414.4,1630.5 to 514.6,1647.5, and the window is 474 wide (474x524). Also at 360x374, 323x792

**/requests/00000000-0000-4000-8000-000000000102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": It sits at 279.5,270.8 to 357.2,302.8, and the window is 323 wide (323x792)

**/requests/00000000-0000-4000-8000-000000000103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": It sits at 279.5,355.6 to 357.2,387.6, and the window is 323 wide (323x792)

**/songs/00000000-0000-4000-8000-000000000701/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,1303 to 952.3,1329, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,1723 to 506.6,1738, and the window is 360 wide (360x374). Also at 474x524, 323x792

**/songs/00000000-0000-4000-8000-000000000701/family?add=1**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,2174 to 952.3,2200, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,2762 to 506.6,2777, and the window is 360 wide (360x374). Also at 474x524, 323x792

**/songs/00000000-0000-4000-8000-000000000702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 411,815 to 952.3,841, and the window is 656 wide (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": It sits at 33,1183 to 506.6,1198, and the window is 360 wide (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song: Porch Light": It sits at 33,1183 to 623.5,1218, and the window is 360 wide (360x374). Also at 474x524, 323x792

**/u/demo_you?tab=collaborators**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,2310.6 to 328.9,2346.6, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": It sits at 224.7,2548.6 to 328.9,2584.6, and the window is 323 wide (323x792)

**/u/demo_you/followers**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,263 to 328.9,299, and the window is 323 wide (323x792)
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOW": It sits at 224.7,453 to 328.9,489, and the window is 323 wide (323x792)

**/u/demo_you/following**
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": It sits at 198.3,263 to 328.9,299, and the window is 323 wide (323x792)

### Behind the tabs or the small player at the end of the page (56)

**/**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384

**/auth**
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 368,273.7 to 464,331.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 498,277.7 to 554,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 606,277.7 to 662,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Like, 0 likes": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384)
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374)

**/auth?mode=signup**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384

**/auth/welcome**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 832x384

**/radio**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

**/radio?ch=heavy**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 368,273.7 to 464,331.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 498,277.7 to 554,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 606,277.7 to 662,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

**/radio?ch=human**
- `div.oa-keys > button.oa-key` "Like, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 10": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 368,273.7 to 464,331.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 498,277.7 to 554,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 606,277.7 to 662,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

**/radio?ch=nope**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 368,273.7 to 464,331.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 498,277.7 to 554,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 606,277.7 to 662,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

**/radio?ch=picks**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 170,277.7 to 226,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 278,277.7 to 334,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 368,273.7 to 464,331.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 498,277.7 to 554,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 606,277.7 to 662,327.7, behind div.oa-foot > nav.oa-tabs (832x384). Also at 360x374

**Listen, radio**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 360x374-simpler, 832x384, 678x466, 832x384-larger, 832x384-simpler

**Listen, song on**
- `div.oa-keys > button.oa-key` "Liked, 1 like": At the end of the page it sits at 9,267.7 to 65,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Comments on this song, 0": At the end of the page it sits at 67,267.7 to 123,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-go` "Tune in": At the end of the page it sits at 132,263.7 to 228,321.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "Up next": At the end of the page it sits at 237,267.7 to 293,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler
- `div.oa-keys > button.oa-key` "More": At the end of the page it sits at 295,267.7 to 351,317.7, behind div.oa-foot > nav.oa-tabs (360x374). Also at 360x374-larger, 832x384, 360x374-simpler, 678x466, 832x384-larger, 832x384-simpler

### Could not be pressed (1)

**Small player**
- `page` "Small player": Could not be pressed: locator.click: Timeout 3000ms exceeded. (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 951x669, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### A song did not start (1)

**Trending, song on**
- `page`: The song tapped in the list did not start (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 323x792, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 951x669, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical

### Text cut off (30)

**/challenges**
- `ul.grid.gap-4 > li.card.card-hover > p.mt-3.flex > span` "Tue, Dec 22, 1:01 AM to Tue, Dec 29, 1:01 AM Central": Text at 57,1101.2 to 339.6,1115.2 runs off the window (323 wide) (323x792)

**/lineups/00000000-0000-4000-8000-000000001601**
- `div.grid.gap-6 > div.card.space-y-4 > div.flex.items-center > span.inline-flex.items-center` "Your saved vote": Text at 265.1,1133.7 to 373.1,1149.7 runs off the window (360 wide) (360x374). Also at 323x792
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,952.2 to 347.1,967.2 runs off the window (323 wide) (323x792)

**/lineups/00000000-0000-4000-8000-000000001602**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,1605.8 to 347.1,1620.8 runs off the window (323 wide) (323x792)

**/lineups/00000000-0000-4000-8000-000000001603**
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": Text at 256.7,1009.8 to 347.1,1024.8 runs off the window (323 wide) (323x792)

**/me/song-files**
- `div.flex.flex-col > ul.mt-3.grid > li.card.flex > span.inline-flex.items-center` "No file yet": Text at 259.2,759.2 to 338.4,775.2 runs off the window (323 wide) (323x792)

**/recipes/00000000-0000-4000-8000-000000003101**
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno v5.5": Text at 397.5,950.3 to 457.9,964.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 391.5,957.3 to 392.5,958.3 (951x669). Also at 656x728, 752x835, 832x384
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno v4.5+": Text at 397.5,1140.3 to 464.6,1154.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 391.5,1147.3 to 392.5,1148.3 (951x669). Also at 656x728, 752x835, 832x384
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-ai` "The artist's AI label: AI": Text at 479.6,1140.3 to 493,1154.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 391.5,1147.3 to 392.5,1148.3 (951x669). Also at 656x728, 752x835, 832x384

**/requests/00000000-0000-4000-8000-000000000102**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": Text at 309.5,279.8 to 347.2,293.8 runs off the window (323 wide) (323x792)

**/requests/00000000-0000-4000-8000-000000000103**
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": Text at 309.5,364.6 to 347.2,378.6 runs off the window (323 wide) (323x792)

**/songs/00000000-0000-4000-8000-000000000701/family**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,1446 to 625.3,1462 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": Text at 356.3,1507 to 618.9,1522 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,1723 to 506.6,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,1723 to 582.4,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": Text at 585.3,1723 to 608.3,1738 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

**/songs/00000000-0000-4000-8000-000000000701/family?add=1**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,2485 to 625.3,2501 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song: Night Bus Home is a remix of this song. Only the two creato": Text at 356.3,2546 to 618.9,2561 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,2762 to 506.6,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,2762 to 582.4,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > span.font-medium.text-fg` "this song": Text at 585.3,2762 to 608.3,2777 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

**/songs/00000000-0000-4000-8000-000000000702/family**
- `ul.grid.gap-3 > li.rounded-card.border > div.flex.flex-wrap > span.inline-flex.items-center` "Waiting for the parent's creator": Text at 394.9,886 to 625.3,902 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "this song is a remix of Demo song: Porch Light. Only the two creators ": Text at 325,947 to 587.7,962 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song with a deliberately long title to test how rows truncate on ": Text at 33,1183 to 506.6,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ol.space-y-6 > ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm` "Demo song with a deliberately long title to test how rows truncate on ": Text at 509.5,1183 to 582.4,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792
- `ul.grid.gap-3 > li.rounded-card.border > p.mt-3.text-sm > a.link.font-medium` "Demo song: Porch Light": Text at 585.3,1183 to 623.5,1198 runs off the window (360 wide) (360x374). Also at 474x524, 323x792

**/u/demo_creator**
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno": Text at 338,1449.3 to 364.8,1463.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 332,1456.3 to 333,1457.3 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=collaborators**
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno": Text at 338,1449.3 to 364.8,1463.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 332,1456.3 to 333,1457.3 (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_creator?tab=credits**
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno": Text at 250,1449.3 to 276.8,1463.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 244,1456.3 to 245,1457.3 (656x728). Also at 752x835, 832x384, 951x669

**/u/demo_creator?tab=delivered**
- `div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 > span.made-tag.made-tag-model` "Made with Suno": Text at 338,1449.3 to 364.8,1463.3 is cut by div.flex.items-center > div.min-w-0.flex-1 > div.flex.min-w-0 > span.inline-flex.shrink-0 at 332,1456.3 to 333,1457.3 (832x384). Also at 656x728, 752x835, 951x669

## Warnings

### Smaller than 40 x 40 to press (1456)

**/**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (474x524). Also at 951x669, 360x374, 323x792, 832x384

**/auth**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (474x524). Also at 832x384, 323x792, 951x669, 360x374

**/auth?mode=signup**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (360x374). Also at 474x524, 832x384, 323x792, 951x669

**/auth/welcome**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 832x384

**/challenges**
- `section.card.space-y-4 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "DRAFT FROM TOP REQUEST": 232.5 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.space-y-4 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "WRITE ONE": 101.7 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.divide-y.divide-ink-600 > li.flex.flex-col > div.min-w-0 > a.block.truncate` "Demo challenge: draft for next week": 282.7 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.space-y-4 > ul.divide-y.divide-ink-600 > li.flex.flex-col > button.inline-flex.select-none` "OPEN IT": 79.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > li.card.card-hover > div.mt-auto.flex > a.relative.z-10` "From the request: Demo request: first dance song": 214 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/challenges/00000000-0000-4000-8000-000000003101**
- `div.container-onus.py-10 > header.mt-6 > p.mt-2.text-sm > a.link` "From the request: Demo request: first dance song": 305.7 x 15 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DC Demo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.select-none` "ON SHORTLIST": 148.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ul.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Paper Boats": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `li.card.min-w-0 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 5 more (report.json)

**/challenges/00000000-0000-4000-8000-000000003102**
- `ol.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DY Demo You · @demo_you": 182.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ol.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Porch Light": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ol.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DC Demo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-8 > ol.space-y-4 > li.card.min-w-0 > a.mt-3.block` "Demo song: Night Bus Home": 486 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-4 > li.card.min-w-0 > div.flex.flex-wrap > a.min-w-0.rounded-md` "DL Demo Listener · @demo_listener": 245.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 2 more (report.json)

**/chat**
- `section.card.mt-10 > ul.mt-4.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "SAVE": 59.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/chat/collabs**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Riso": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Paper": 76.8 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Dusk": 72.8 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Listener": 107.1 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 3 more (report.json)

**/chat/general**
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Night": 73.7 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Riso": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Paper": 76.8 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-4 > header.border-b.border-ink-600 > div.mt-2.flex > button.inline-flex.items-center` "Dusk": 72.8 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.group.flex > div.min-w-0.flex-1 > div.flex.flex-wrap > a.font-semibold` "Demo Creator": 102.6 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/collabs**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "CLOSED": 79.1 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "ANYWHERE": 102.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REMOTE ONLY": 120.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs?role=mixer**
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "CLOSED": 79.1 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "ANYWHERE": 102.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REMOTE ONLY": 120.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.container-onus.py-12 > div.mt-10.flex > div.flex.flex-col > button.inline-flex.select-none` "SAVE THIS SEARCH": 176.6 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/00000000-0000-4000-8000-000000000401**
- `div.min-w-0.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `li.rounded-card.border > div.flex.items-start > div.flex.shrink-0 > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `ul.space-y-3 > li.rounded-card.border > div.flex.items-start > a.min-w-0.rounded-md` "DY Demo You · 6m ago": 168.8 x 32 to press (474x524). Also at 656x728, 323x792, 360x374
- `ul.space-y-3 > li.rounded-card.border > div.flex.items-start > a.min-w-0.rounded-md` "DY Demo You · 7m ago": 168.8 x 32 to press (752x835). Also at 832x384, 951x669

**/collabs/00000000-0000-4000-8000-000000000403**
- `div.mt-6.grid > div.min-w-0.space-y-8 > section.card.p-5 > a.link.mt-4` "Hear the song this is about": 185.3 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/00000000-0000-4000-8000-000000000403/edit**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Vocalist": 108.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Lyricist": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Producer": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Mixer": 65 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Mastering": 96.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 40 more (report.json)

**/collabs/00000000-0000-4000-8000-000000000404**
- `aside.min-w-0.space-y-4 > section.card.p-5 > div.mt-4.border-t > button.btn-quiet` "Report post": 104.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/collabs/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Vocalist": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Lyricist": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Producer": 88.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Mixer": 65 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.mt-1.flex > button.inline-flex.min-h-8` "Mastering": 96.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 40 more (report.json)

**/curators**
- `div.container-onus.py-12 > div.flex.flex-col > div.flex.shrink-0 > a.inline-flex.select-none` "CURATOR PICKS RADIO": 205 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.min-w-0.space-y-10 > section.space-y-4 > div.flex.flex-wrap > button.inline-flex.select-none` "STOP CURATING": 132.2 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.space-y-4 > article.card.space-y-4 > div.flex.flex-wrap > a.rounded-md` "DC Demo Creator · @demo_creator": 234.9 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `h3#queue-song-h > a` "Demo song: Night Bus Home": 240 x 22 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.space-y-3 > li.card.p-4 > div.flex.flex-wrap > a.min-w-0.truncate` "Demo song: Porch Light": 173.3 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/detective**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN CASES": 107.1 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REVEALED": 92.6 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective?status=revealed**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN CASES": 107.1 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REVEALED": 92.6 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/00000000-0000-4000-8000-000000001801**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > section.card.space-y-4 > div.flex.flex-wrap > button.inline-flex.min-h-8` "pop": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > section.card.space-y-4 > div.flex.flex-wrap > button.inline-flex.min-h-8` "r&b": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- and 22 more (report.json)

**/detective/00000000-0000-4000-8000-000000001802**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.space-y-8 > section.card.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/00000000-0000-4000-8000-000000001803**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-8.space-y-8 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mx-auto.max-w-3xl > div.mt-8.space-y-8 > p.text-sm > a.link` "Open the song page": 124.8 x 15 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728

**/detective/new**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "One of my songs": 163 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Paste a Suno song link": 197.6 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "pop": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "r&b": 49.4 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "soul": 57.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- and 21 more (report.json)

**/explore?tab=genres**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop 4 uses": 62.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B 3 uses": 62.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Folk 2 uses": 70.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "House 2 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 5 more (report.json)

**/explore?tab=genres&genre=Pop**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop 4 uses": 62.6 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B 3 uses": 62.6 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Folk 2 uses": 70.4 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "House 2 uses": 78.2 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- and 9 more (report.json)

**/explore?tab=genres&genre=Soul**
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Lo-fi 5 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop 4 uses": 62.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B 3 uses": 62.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Folk 2 uses": 70.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-8 > div.flex.flex-wrap > button.inline-flex.min-h-8` "House 2 uses": 78.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 8 more (report.json)

**/explore?tab=musicians**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Open to collabs": 143 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All genres": 124 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 18 more (report.json)

**/explore?tab=musicians&open=collabs**
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Open to collabs": 163 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All genres": 124 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div#explore-panel > div.flex.flex-col > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 17 more (report.json)

**/explore?tab=new**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 108.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Suno": 57.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Treblo": 72.8 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Google Flow Music": 158.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Eleven Music": 119.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 11 more (report.json)

**/explore?tab=new&made_with=treblo**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 88.4 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Suno": 57.2 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Treblo": 92.8 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Google Flow Music": 158.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Eleven Music": 119.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 8 more (report.json)

**/explore?tab=new&made=human**
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Any tool": 108.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Suno": 57.2 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Treblo": 72.8 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Google Flow Music": 158.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div#explore-panel > div.space-y-3 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Eleven Music": 119.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 11 more (report.json)

**/explore?tab=trending**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 408 x 20 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/feed**
- `div.grid.gap-8 > div.min-w-0 > div.flex.flex-wrap > a.inline-flex.select-none` "ADD A SONG": 133.4 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.flex.items-center` "See all trending songs": 68.1 x 28 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.min-w-0 > section.mt-6 > div.mb-3.flex > a.text-sm.font-medium` "See this week's challenge": 161.6 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Porch Light": 234 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `ul.grid.gap-3 > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": 234 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 15 more (report.json)

**/find**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 127.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Has songs": 96.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "SAVE THIS SEARCH": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 4 more (report.json)

**/find?role=vocalist&available=1**
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Available now": 147.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0 > div.mt-4.flex > div.flex.flex-wrap > button.inline-flex.min-h-8` "Has songs": 96.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.grid.gap-4 > article.card.flex > div.mt-auto.pt-4 > a.btn-quiet` "Message": 90.3 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `aside.min-w-0 > section.card.p-5 > div.mt-4.space-y-2 > button.inline-flex.select-none` "SAVE THIS SEARCH": 486 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > ul.mt-4.divide-y > li.py-3 > button.text-left.text-sm` "Demo search: Vocalist, Soul": 177.2 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 4 more (report.json)

**/forum/00000000-0000-4000-8000-000000001301**
- `div.mx-auto.max-w-3xl > article.mt-6 > div.flex.flex-wrap > a` "Prompts": 68.4 x 27 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-6 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 101.3 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5 > a.group.mt-2` "Demo song: Night Bus Home Made with Suno v4.5+ The artist's AI label: ": 341.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `article.mt-6 > div.card.mt-6 > div.mt-5.flex > button.btn-quiet` "Report topic": 107.7 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ol.space-y-3 > li.rounded-card.border > div.flex.items-start > a.flex.min-w-0` "DY Demo You · 1h ago": 158.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 4 more (report.json)

**/forum/new**
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "General": 100.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Feedback": 88.4 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Prompts": 80.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Showcase": 88.4 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `form.mt-10.space-y-8 > section.card.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Collabs": 80.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 1 more (report.json)

**/guess**
- `section.card.p-5 > li.flex.items-center > span.min-w-0.truncate > a.link` "Demo Listener": 90.7 x 15 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section.card.p-5 > li.flex.items-center > span.min-w-0.truncate > a.link` "Demo You": 64 x 15 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section.card.p-5 > li.flex.items-center > span.min-w-0.truncate > a.link` "Demo Creator": 87.7 x 15 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/help**
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "1. What ONUS is": 103.9 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "2. Asking for a song": 120.9 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "3. Filling requests for others": 170.2 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "4. Collabs": 61.8 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `article.mx-auto.max-w-2xl > nav.mt-8.rounded-card > ol.mt-2.grid > a.link.inline-flex` "5. Collaborators on a profile": 169.5 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 6 more (report.json)

**/inbox/demo_creator**
- `div.mx-auto.flex > div.card.mt-4 > header.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384

**/lineups**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "VOTING OPEN": 113.3 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "KEEPER PICKED": 129.3 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups?status=closed**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "VOTING OPEN": 113.3 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "KEEPER PICKED": 129.3 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001601**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001602**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `section.card.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/lineups/00000000-0000-4000-8000-000000001603**
- `div.mx-auto.max-w-3xl > header.mt-6 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.card.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/make**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See prompt recipes": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See prompt relays": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See collabs": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See the request board": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "See sealed songs": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/me/song-files**
- `ul.mt-3.grid > li.card.flex > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Treblo Tidewater": 278.8 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/notifications**
- `div.mx-auto.max-w-2xl > div.flex.flex-col > div.flex.shrink-0 > button.inline-flex.select-none` "MARK ALL READ": 157.4 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "CONFIRM LINK": 145 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "DECLINE": 84.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/play**
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Tune in": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Play today's five": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Vote on a lineup": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Solve a case": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-12 > ul.mt-10.grid > li.card.card-hover > a.link.mt-4` "Browse the vault": 286 x 28 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835

**/player**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (474x524). Also at 951x669, 360x374, 323x792, 832x384

**/player, radio**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 314.3 x 37 to press (384x832). Also at 360x374, 360x374-larger, 360x840-half-horizontal, 416x657, 832x384, 466x678, 360x374-simpler, 678x466, 323x792, 360x840, 816x616, 951x669-half-horizontal, 951x669, 832x384-larger, 951x669-half-vertical, 474x524, 728x656, 832x384-simpler, 951x669-flat-vertical

**/playlists/00000000-0000-4000-8000-000000001101**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "PLAY": 82.1 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "MOVE OR REMOVE": 173.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "EDIT": 81.2 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 1 more (report.json)

**/playlists/00000000-0000-4000-8000-000000001102**
- `header.mt-6.flex > div.min-w-0.flex-1 > div.mt-2.flex > a.flex.items-center` "DY Demo You": 94 x 24 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "EDIT": 81.2 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.container-onus.py-10 > div.mx-auto.max-w-3xl > div.mt-6.flex > button.inline-flex.select-none` "DELETE PLAYLIST": 166.7 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728

**/posts/00000000-0000-4000-8000-000000000801**
- `article.card.p-4 > header.flex.items-center > div.min-w-0 > a.block.truncate` "Demo Creator": 188.7 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > div.mt-4 > a.group.mt-2` "Demo song: Night Bus Home Made with Suno v4.5+ The artist's AI label: ": 341.5 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.inline-flex.items-center` "Unlike, 1 likes": 51.8 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6 > article.card.p-4 > footer.mt-4.flex > button.btn-quiet.ml-auto` "Report": 77.6 x 32 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.card.mt-4 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "COMMENT": 93.9 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 4 more (report.json)

**/radio**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 474x524, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 951x669, 678x466, 323x792, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 314.3 x 37 to press (384x832). Also at 360x374, 360x374-larger, 360x840-half-horizontal, 474x524, 416x657, 466x678, 832x384, 360x374-simpler, 951x669, 678x466, 323x792, 360x840, 816x616, 951x669-half-horizontal, 832x384-larger, 951x669-half-vertical, 728x656, 832x384-simpler, 951x669-flat-vertical

**/radio?ch=heavy**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `p.oa-name > a` "Demo song: Night Bus Home": 264.3 x 31 to press (323x792). Also at 951x669, 832x384, 360x374, 474x524

**/radio?ch=human**
- `div.oa-by > a` "@demo_you": 93.2 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `p.oa-name > a` "Demo song: Porch Light": 243.9 x 34 to press (832x384). Also at 323x792, 951x669, 360x374, 474x524

**/radio?ch=nope**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (832x384). Also at 323x792, 951x669, 360x374, 474x524

**/radio?ch=picks**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (832x384). Also at 323x792, 951x669, 360x374, 474x524

**/radio/station**
- `section.mt-10.grid > div.min-w-0 > p.mt-2.font-mono > a.link.text-fg-soft` "@demo_creator": 109.2 x 18 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.min-w-0 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.min-w-0 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Dislike, 1 dislike": 55.8 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.min-w-0 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Your heat is on this song, 1 heat": 117.9 x 36 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (474x524). Also at 951x669, 360x374, 323x792, 656x728, 752x835, 832x384
- and 14 more (report.json)

**/recipes**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MOST USED": 103.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "YOURS": 71.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Paper lanterns": 184.9 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Night bus fork": 180.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/recipes?q=zzzzqq**
- `div.container-onus.py-12 > div.mt-10.flex > div.relative.w-full > button.absolute.inline-flex` "Clear search": 28 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MOST USED": 103.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "YOURS": 71.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=mine**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MOST USED": 103.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "YOURS": 71.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/recipes?sort=used**
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "NEWEST": 81.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MOST USED": 103.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10.flex > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "YOURS": 71.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Porch light soul": 190.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-4 > article.card.card-hover > h3.text-base.font-semibold > a.underline.underline-offset-4` "Demo recipe: Night bus fork": 180.7 x 17 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/recipes/00000000-0000-4000-8000-000000003101**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "EDIT": 81.2 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "REMOVE": 105.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 11 more (report.json)

**/recipes/00000000-0000-4000-8000-000000003101?edit=1**
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 100.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Verse]": 100.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Pre-Chorus]": 119.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Chorus]": 108.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-8 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Bridge]": 88.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 6 more (report.json)

**/recipes/00000000-0000-4000-8000-000000003102**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > p.mt-3.flex > a.link` "Demo recipe: Porch light soul": 181.1 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy structure tags": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 2 more (report.json)

**/recipes/00000000-0000-4000-8000-000000003103**
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.mt-4.flex > a.flex.items-center` "DL Demo Listener": 142.1 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy style prompt": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mb-3.flex > button.btn-quiet` "Copy lyrics": 69.3 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `section#recipe-songs > div.mb-3.flex > button.btn-quiet` "I made a song from this": 166.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384

**/recipes/new**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Verse]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Pre-Chorus]": 119.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Chorus]": 88.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Bridge]": 88.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/recipes/new?song=00000000-0000-4000-8000-000000000701**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Intro]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Verse]": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Pre-Chorus]": 119.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Chorus]": 88.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "[Bridge]": 88.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 5 more (report.json)

**/relays**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "ADDING PIECES": 126.4 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MAKING THE SONG": 148.1 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REVEALED": 92.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: porch swing": 160.5 x 17 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: midnight diner": 174.7 x 17 to press (474x524). Also at 323x792, 360x374

**/relays?status=finished**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "ADDING PIECES": 126.4 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MAKING THE SONG": 148.1 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REVEALED": 92.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: train window": 163.9 x 17 to press (474x524). Also at 323x792, 360x374

**/relays?status=revealed**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "ADDING PIECES": 126.4 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MAKING THE SONG": 148.1 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "REVEALED": 92.6 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `article.card.card-hover > div.flex.items-start > h3.min-w-0.flex-1 > a.underline.underline-offset-4` "Demo relay: rooftop garden": 177.6 x 17 to press (474x524). Also at 323x792, 360x374

**/relays/00000000-0000-4000-8000-000000003201**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 92.1 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "LEAVE RELAY": 113.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": 88.7 x 20 to press (474x524). Also at 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": 100.7 x 20 to press (474x524). Also at 951x669, 360x374, 656x728, 752x835, 832x384

**/relays/00000000-0000-4000-8000-000000003202**
- `section.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo Creator": 75.2 x 16 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo You": 54.8 x 16 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `li.flex.gap-3 > div.min-w-0.flex-1 > p.flex.items-center > a.link` "Demo Listener": 77.8 x 16 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- and 3 more (report.json)

**/relays/00000000-0000-4000-8000-000000003203**
- `div.grid.gap-3 > div.rounded-lg.border > div.flex.items-center > button.btn-quiet` "Copy style": 69.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.grid.gap-3 > div.rounded-lg.border > div.flex.items-center > button.btn-quiet` "Copy lyrics": 69.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > section.card.space-y-5 > summary.btn-quiet.cursor-pointer` "See who wrote each piece": 162.5 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 10.1 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 656x728, 752x835
- and 2 more (report.json)

**/relays/00000000-0000-4000-8000-000000003204**
- `section.card.p-5 > ol.mt-3.space-y-2 > li.flex.flex-wrap > button.btn-quiet.btn-quiet-danger` "Take out Demo Listener": 86.3 x 32 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.mx-auto.mt-6 > section.card.p-5 > div.mt-4.flex > button.inline-flex.select-none` "REMOVE RELAY": 152.5 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `div.container-onus.py-10 > div.mx-auto.mt-6 > div.flex.justify-end > button.inline-flex.select-none` "COPY LINK TO INVITE PLAYERS": 253.9 x 36 to press (360x374). Also at 832x384, 323x792, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": 10.1 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 656x728, 752x835
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": 18 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 656x728, 752x835

**/relays/new**
- `form.card.mt-10 > ol.space-y-2 > li.flex.flex-wrap > select.input.h-9` "Style tag Lyric line Section tag": 154 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 1 down": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Remove piece 1": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 2 up": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `ol.space-y-2 > li.flex.flex-wrap > span.flex.gap-1 > button.inline-flex.h-9` "Move piece 2 down": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 13 more (report.json)

**/requests**
- `main#main > div.container-onus.py-12 > section.card.flex > a.inline-flex.shrink-0` "Enter or listen": 110.5 x 20 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "IN PROGRESS": 117 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "DELIVERED": 101.2 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.flex.flex-col > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "COMPLETED": 108.7 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 17 more (report.json)

**/requests/00000000-0000-4000-8000-000000000101**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DY Demo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "EDIT GOAL OR LAST DAY": 212 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > section.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "CLOSE BACKING": 157.8 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 6 more (report.json)

**/requests/00000000-0000-4000-8000-000000000102**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DL Demo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `main#main > div.container-onus.py-10 > div.flex.items-start > a.shrink-0.font-semibold` "Open the challenge": 124.1 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/requests/00000000-0000-4000-8000-000000000103**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DL Demo Listener · @demo_listener": 253.2 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `section.card.p-5 > div.mt-6.border-t > div.mt-4.flex > button.inline-flex.select-none` "CHANGE MY BACKING": 195.7 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 1 more (report.json)

**/requests/00000000-0000-4000-8000-000000000104**
- `div.container-onus.py-10 > header.mt-6 > div.mt-4.flex > a.rounded-md` "DY Demo You · @demo_you": 190.4 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `header.mt-6 > div.mt-4.flex > div.flex.items-center > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-4.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.min-w-0.space-y-8 > div.mt-4.space-y-3 > div.flex.flex-wrap > button.btn-quiet` "Report": 77.6 x 32 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 4 more (report.json)

**/requests/new**
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.mt-10 > form.space-y-7 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Indie": 65 x 32 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 20 more (report.json)

**/reset**
- `div.card.mx-auto > form.mt-7.space-y-5 > div.relative > button.absolute.inset-y-1` "Show password": 72.8 x 38 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374

**/rooms**
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "OPEN": 62.3 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "MINE": 58.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.mt-10 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "CLOSED": 79.1 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/rooms/00000000-0000-4000-8000-000000004101**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DC Demo Creator Vocalist · 5h ago · 1:01": 159.1 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "ARCHIVE": 84.2 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "ACCEPT": 100.4 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A LINK": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 7 more (report.json)

**/rooms/00000000-0000-4000-8000-000000004102**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.flex.flex-wrap > a.flex.min-w-0` "DY Demo You Producer · 1h ago": 133.4 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3 > a.btn-quiet` "Open take": 95.9 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "REMOVE": 103.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A LINK": 67.9 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.grid.gap-4 > div.inline-flex.max-w-full > div.no-scrollbar.flex > button.h-9.shrink-0` "A FILE": 65.7 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 1 more (report.json)

**/rooms/new**
- `div.mx-auto.max-w-2xl > form.card.mt-10 > div.flex.items-start > button.relative.inline-flex`: 44 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669

**/seals**
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "COPY PRIVATE LINK": 179.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > a.inline-flex.select-none` "EDIT": 81.2 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "MAKE A NEW LINK": 169.7 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.space-y-4 > li.card.p-5 > div.mt-5.flex > button.inline-flex.select-none` "REMOVE": 105.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 1 more (report.json)

**/settings**
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 77.8 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 90.4 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 77.8 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 64.1 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- `section.card.p-6 > div.mt-6.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Indie": 72.8 x 36 to press (360x374-larger). Also at 951x669, 360x374-simpler, 752x835, 656x728-larger, 832x384, 656x728-simpler, 360x374, 832x384-larger, 474x524, 832x384-simpler, 323x792, 656x728
- and 98 more (report.json)

**/songs/00000000-0000-4000-8000-000000000701**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Model: Suno v5.5 , see more songs made with it": 112.5 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.min-w-0.flex-1 > div.rounded-md.border > div.mt-2.flex > button.inline-flex.items-center` "AI": 37.6 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.min-w-0.flex-1 > div.rounded-md.border > div.mt-2.flex > button.inline-flex.items-center` "AI+Human": 84.7 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.min-w-0.flex-1 > div.rounded-md.border > div.mt-2.flex > button.inline-flex.items-center` "Human+AI": 84.7 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 91 more (report.json)

**/songs/00000000-0000-4000-8000-000000000701/family**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "CONFIRM LINK": 145 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "DECLINE": 84.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 6 more (report.json)

**/songs/00000000-0000-4000-8000-000000000701/family?add=1**
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "CONFIRM LINK": 145 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > button.inline-flex.select-none` "DECLINE": 84.8 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.mt-4.space-y-3 > li.rounded-card.border > div.mt-3.flex > a.btn-quiet` "Listen first": 77.6 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 6 more (report.json)

**/songs/00000000-0000-4000-8000-000000000702**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Model: Suno v4.5+ , see more songs made with it": 120 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 58.4 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 11 more (report.json)

**/songs/00000000-0000-4000-8000-000000000702/family**
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.link.inline-flex` "Open on Suno (opens in a new tab)": 107.4 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `ul.grid.gap-3 > li.rounded-card.border > div.mt-3.flex > button.btn-quiet.btn-quiet-danger` "Remove link": 107.8 x 32 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 211.7 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.rounded-card.border-2 > div.flex.items-center > div.min-w-0 > a.inline-flex.items-center` "DC Demo Creator": 105.2 x 24 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.flex.flex-wrap > div.flex.items-center > div.min-w-0 > a.block.truncate` "Demo song: Night Bus Home": 209.1 x 26 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 5 more (report.json)

**/songs/00000000-0000-4000-8000-000000000703**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `section.space-y-3 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `section.space-y-3 > div.space-y-3 > div.flex.flex-wrap > button.inline-flex.select-none` "MATCH MY WEATHER": 189.5 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- and 8 more (report.json)

**/songs/00000000-0000-4000-8000-000000000705**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Suno": 108.4 x 20 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (752x835). Also at 474x524, 656x728, 832x384, 323x792, 951x669, 360x374
- and 9 more (report.json)

**/songs/00000000-0000-4000-8000-000000000706**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DY Demo You": 114.5 x 34 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Treblo , open on Treblo": 127.5 x 26 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Model: Treblo v2 , see more songs made with it": 107.3 x 26 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-3 > button.mt-1.inline-flex` "Edit style and genres": 148.8 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Treblo": 114.5 x 20 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 26 more (report.json)

**/songs/00000000-0000-4000-8000-000000000707**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DC Demo Creator": 138.7 x 34 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Udio , open on Udio": 119.1 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on Udio": 104.6 x 20 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 8 more (report.json)

**/songs/00000000-0000-4000-8000-000000000708**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DL Demo Listener": 142.1 x 34 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Model: Eleven Music v1 , see more songs made with it": 145.3 x 26 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "COPY LINK": 121.3 x 36 to press (951x669). Also at 752x835, 832x384, 360x374, 474x524, 323x792, 656x728
- and 7 more (report.json)

**/songs/00000000-0000-4000-8000-000000000709**
- `header.flex.flex-col > div.min-w-0.flex-1 > div.mt-4.flex > a.flex.items-center` "DL Demo Listener": 142.1 x 34 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `header.flex.flex-col > div.min-w-0.flex-1 > div.flex.flex-wrap > a.inline-flex.items-center` "Made with Another tool , open on its site": 159.8 x 26 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.space-y-4 > div.overflow-hidden.rounded-card > div.flex.items-center > a.inline-flex.shrink-0` "Open on SoundCloud": 154.3 x 20 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 36 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.mt-6.grid > div.min-w-0.space-y-8 > div.flex.flex-wrap > button.inline-flex.select-none` "ADD TO PLAYLIST": 166.3 x 36 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 8 more (report.json)

**/songs/new**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 22 more (report.json)

**/songs/new?tool=eleven_music**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 22 more (report.json)

**/songs/new?tool=human**
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Indie": 65 x 32 to press (474x524). Also at 323x792, 951x669, 360x374, 656x728, 752x835, 832x384
- and 21 more (report.json)

**/songs/new?tool=treblo**
- `div.space-y-6 > div.flex.flex-wrap > label.inline-flex.cursor-pointer > input.h-4.w-4` ":r4:": 77.7 x 36 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 22 more (report.json)

**/songs/new?tool=udio**
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Pop": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Hip hop": 80.6 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "R&B": 49.4 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Rock": 57.2 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- `div.space-y-6 > div.space-y-6 > div.flex.flex-wrap > button.inline-flex.min-h-8` "Indie": 65 x 32 to press (360x374). Also at 832x384, 951x669, 474x524, 323x792, 656x728, 752x835
- and 23 more (report.json)

**/u/demo_creator**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.CREATOR ON SUNO": 234.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 14 more (report.json)

**/u/demo_creator?tab=collaborators**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.CREATOR ON SUNO": 234.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 17 more (report.json)

**/u/demo_creator?tab=credits**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.CREATOR ON SUNO": 234.1 x 36 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (656x728). Also at 360x374, 474x524, 752x835, 832x384, 323x792, 951x669
- and 15 more (report.json)

**/u/demo_creator?tab=delivered**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.CREATOR ON SUNO": 234.1 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 follower": 60.5 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 15 more (report.json)

**/u/demo_newcomer?tab=collaborators**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "FOLLOW": 104.2 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "MESSAGE": 114.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "0 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "0 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 3 more (report.json)

**/u/demo_you**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "EDIT PROFILE": 139.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.YOU ON SUNO": 198.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 16 more (report.json)

**/u/demo_you?tab=collaborators**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "EDIT PROFILE": 139.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.YOU ON SUNO": 198.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 13 more (report.json)

**/u/demo_you?tab=playlists**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "EDIT PROFILE": 139.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.YOU ON SUNO": 198.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 10 more (report.json)

**/u/demo_you?tab=posts**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "EDIT PROFILE": 139.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.YOU ON SUNO": 198.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 12 more (report.json)

**/u/demo_you?tab=videos**
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "EDIT PROFILE": 139.9 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > button.inline-flex.select-none` "SHARE FLYER": 141 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.relative.px-5 > div.-mt-12.flex > div.flex.flex-wrap > a.inline-flex.select-none` "@DEMO.YOU ON SUNO": 198.8 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "2 followers": 67.7 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `section.card.relative > div.relative.px-5 > div.mt-4.flex > a.inline-flex.items-center` "1 following": 67.1 x 28 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 12 more (report.json)

**/u/demo_you/followers**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Following1": 97.4 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": 19.5 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Listener": 45.8 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- and 1 more (report.json)

**/u/demo_you/following**
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Followers2": 98.3 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `main#main > div.container-onus.py-12 > nav.mt-8.flex > a.relative.-mb-px` "Following1": 97.4 x 38 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": 19.5 x 26 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524
- `ul.grid.gap-4 > div.card.flex > div.flex.items-start > button.inline-flex.select-none` "FOLLOWING": 130.5 x 36 to press (832x384). Also at 656x728, 752x835, 323x792, 951x669, 360x374, 474x524

**/vault**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 116.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Surprise key change": 174.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Stray ad lib": 119.6 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Instrument out of nowhere": 221 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Genre swerve": 119.6 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- and 8 more (report.json)

**/vault?kind=stray_ad_lib**
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "All kinds": 96.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Surprise key change": 174.2 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Stray ad lib": 139.6 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Instrument out of nowhere": 221 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- `div.container-onus.py-12 > div.mt-10 > div.no-scrollbar.-mx-6 > button.inline-flex.min-h-8` "Genre swerve": 119.6 x 32 to press (323x792). Also at 951x669, 752x835, 832x384, 360x374, 474x524, 656x728
- and 5 more (report.json)

**Community, song on**
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

**Explore, song on**
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

**Library**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 127.5 x 36 to press (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Library, song on**
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "NEW PLAYLIST": 147.5 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 832x384, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical
- `main#main > div.pb-6 > div.px-4.py-3 > button.inline-flex.select-none` "New playlist": 127.5 x 36 to press (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Listen, radio**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (360x374). Also at 384x832, 360x374-larger, 752x835, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 416x657, 832x384, 466x678, 656x728-half-vertical, 669x951-half-vertical, 656x728-larger, 323x792, 616x816, 678x466, 656x728-flat-vertical, 669x951-flat-vertical, 669x951, 656x728-simpler, 816x616, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 474x524, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 290.2 x 34 to press (360x374). Also at 384x832, 360x374-larger, 360x840-half-horizontal, 360x374-simpler, 416x657, 832x384, 466x678, 323x792, 678x466, 816x616, 360x840, 951x669-half-horizontal, 951x669, 832x384-larger, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 951x669-flat-vertical

**Listen, radio, comments**
- `div.card.mt-3 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "COMMENT": 93.9 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 323x792, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 360x840, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.card.mt-3 > form.flex.flex-col > div.flex.items-center > button.inline-flex.select-none` "Comment": 91 x 36 to press (360x374-simpler). Also at 656x728-simpler, 832x384-simpler

**Listen, radio, more**
- `div.flex.flex-col > div.flex.flex-wrap > div.flex.flex-wrap > button.inline-flex.items-center` "mind blown, 1. Remove your reaction": 47.2 x 28 to press (752x835). Also at 384x832, 360x374-larger, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.flex.flex-wrap > div.flex.flex-wrap > div.relative > button.inline-flex.items-center` "Add a reaction to this song": 28 x 28 to press (752x835). Also at 384x832, 360x374-larger, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.oa-scroll > div.border-t.border-ink-600 > button.btn-quiet` "Report this song": 130.5 x 32 to press (752x835). Also at 384x832, 360x374-larger, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 656x728-larger, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 832x384-larger, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Liked, 1 like": 94.1 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- `div.px-4.pb-4 > div.flex.flex-col > div.flex.flex-wrap > button.inline-flex.items-center` "Dislike, 1 dislike": 55.8 x 36 to press (752x835). Also at 384x832, 360x374, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 360x374-simpler, 832x384, 416x657, 466x678, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 656x728-simpler, 816x616, 360x840, 669x951, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 616x816-half-vertical, 951x669-half-vertical, 728x656, 474x524, 832x384-simpler, 1080x792, 616x816-flat-vertical, 951x669-flat-vertical
- and 1 more (report.json)

**Listen, song on**
- `div.oa-by > a` "@demo_creator": 118.5 x 32 to press (752x835). Also at 656x728-half-horizontal, 669x951-half-horizontal, 832x384, 656x728-half-vertical, 669x951-half-vertical, 678x466, 616x816, 656x728-larger, 656x728-flat-vertical, 669x951-flat-vertical, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `p.oa-name > a` "Demo song: Night Bus Home": 314.3 x 37 to press (384x832). Also at 360x840-half-horizontal, 416x657, 832x384, 466x678, 678x466, 323x792, 360x840, 816x616, 951x669-half-horizontal, 951x669, 832x384-larger, 951x669-half-vertical, 474x524, 728x656, 832x384-simpler, 951x669-flat-vertical
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

**Player, song**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 494 x 20 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 951x669, 692x717, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

**Trending, song on**
- `div.oa-embed > details.group.card > summary.flex.cursor-pointer` "How trending works": 494 x 20 to press (752x835). Also at 384x832, 360x374, 360x374-larger, 656x728-half-horizontal, 360x840-half-horizontal, 669x951-half-horizontal, 416x657, 466x678, 832x384, 360x374-simpler, 656x728-half-vertical, 669x951-half-vertical, 678x466, 323x792, 616x816, 656x728-flat-vertical, 669x951-flat-vertical, 360x840, 816x616, 669x951, 656x728-simpler, 616x816-half-horizontal, 951x669-half-horizontal, 656x728, 692x717, 951x669, 832x384-larger, 616x816-half-vertical, 951x669-half-vertical, 474x524, 728x656, 1080x792, 832x384-simpler, 616x816-flat-vertical, 951x669-flat-vertical
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

**You, song on**
- `div#root > div.pointer-events-none.fixed > div.pointer-events-auto.flex > button.-my-1.inline-flex` "Close message": 32 x 32 to press (951x669-half-horizontal). Also at 951x669, 951x669-half-vertical, 1080x792, 951x669-flat-vertical

### Name squeezed to a few letters (30)

**/explore?tab=genres&genre=Soul**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 951x669, 656x728, 752x835
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=musicians**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 951x669, 656x728, 752x835
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 951x669, 656x728, 752x835

**/explore?tab=musicians&open=collabs**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

**/radio/station**
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Porch Light": Only 30 px wide, so nearly all of it is dots (360x374)
- `li.flex.items-center > div.min-w-0.flex-1 > div.flex.items-start > a.link.line-clamp-2` "Demo song: Paper Boats": Only 27 px wide, so nearly all of it is dots (323x792)

**/recipes/00000000-0000-4000-8000-000000003101**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (951x669). Also at 832x384

**/relays/00000000-0000-4000-8000-000000003201**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 3 px wide, so nearly all of it is dots (323x792)
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": Only 10 px wide, so nearly all of it is dots (360x374)
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": Only 39 px wide, so nearly all of it is dots (360x374)

**/relays/00000000-0000-4000-8000-000000003202**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Creator": Only 10 px wide, so nearly all of it is dots (360x374)
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 10 px wide, so nearly all of it is dots (360x374)

**/relays/00000000-0000-4000-8000-000000003203**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 10 px wide, so nearly all of it is dots (360x374)
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": Only 10 px wide, so nearly all of it is dots (360x374)

**/relays/00000000-0000-4000-8000-000000003204**
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo Listener": Only 18 px wide, so nearly all of it is dots (360x374). Also at 474x524
- `ol.mt-3.space-y-2 > li.flex.flex-wrap > span.flex.min-w-0 > a.truncate.text-sm` "Demo You (you)": Only 10 px wide, so nearly all of it is dots (360x374)

**/settings**
- `ol.space-y-2 > li.flex.items-center > span.min-w-0.flex-1 > span.block.truncate` "Demo song: Porch Light": Only 16 px wide, so nearly all of it is dots (360x374-larger). Also at 323x792
- `ol.space-y-2 > li.flex.items-center > span.min-w-0.flex-1 > span.block.truncate` "Demo video: visualizer": Only 16 px wide, so nearly all of it is dots (360x374-larger). Also at 323x792

**/u/demo_creator**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=collaborators**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=credits**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_creator?tab=delivered**
- `div.card.card-hover > div.flex.items-center > div.min-w-0.flex-1 > a.block.truncate` "Demo song: Night Bus Home": Only 34 px wide, so nearly all of it is dots (832x384). Also at 951x669

**/u/demo_you?tab=collaborators**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you/followers**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

**/u/demo_you/following**
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > a.block.truncate` "Demo Creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669
- `div.card.flex > div.flex.items-start > div.min-w-0.flex-1 > p.truncate.text-xs` "@demo_creator": Only 19 px wide, so nearly all of it is dots (832x384). Also at 656x728, 752x835, 951x669

### Words wider than their button (2)

**/guess**
- `section.card.space-y-7 > div.grid.grid-cols-2 > button.flex.flex-col > span.flex.items-center` "AI+HUMAN": The words are 103 wide in a button of 106.5 (951x669). Also at 656x728, 752x835, 832x384
- `section.card.space-y-7 > div.grid.grid-cols-2 > button.flex.flex-col > span.flex.items-center` "HUMAN+AI": The words are 103 wide in a button of 106.5 (951x669). Also at 656x728, 752x835, 832x384

### Tab on the crease of a half-folded phone (4)

**/radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Listen, radio**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Listen, song on**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

**Player, song**
- `nav.oa-tabs > a` "Library": This tab sits on the crease at 328 from the left (656x728-half-vertical). Also at 669x951-half-vertical, 616x816-half-vertical, 951x669-half-vertical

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
- Player, song, queue at 1080x792: no button for it on this shape
- Player, song, queue at 323x792: no button for it on this shape
- Player, song, queue at 360x374-larger: no button for it on this shape
- Player, song, queue at 360x374-simpler: no button for it on this shape
- Player, song, queue at 360x374: no button for it on this shape
- Player, song, queue at 360x840-half-horizontal: no button for it on this shape
- Player, song, queue at 360x840: no button for it on this shape
- Player, song, queue at 384x832: no button for it on this shape
- Player, song, queue at 416x657: no button for it on this shape
- Player, song, queue at 466x678: no button for it on this shape
- Player, song, queue at 474x524: no button for it on this shape
- Player, song, queue at 616x816-flat-vertical: no button for it on this shape
- Player, song, queue at 616x816-half-horizontal: no button for it on this shape
- Player, song, queue at 616x816-half-vertical: no button for it on this shape
- Player, song, queue at 616x816: no button for it on this shape
- Player, song, queue at 656x728-flat-vertical: no button for it on this shape
- Player, song, queue at 656x728-half-horizontal: no button for it on this shape
- Player, song, queue at 656x728-half-vertical: no button for it on this shape
- Player, song, queue at 656x728-larger: no button for it on this shape
- Player, song, queue at 656x728-simpler: no button for it on this shape
- Player, song, queue at 656x728: no button for it on this shape
- Player, song, queue at 669x951-flat-vertical: no button for it on this shape
- Player, song, queue at 669x951-half-horizontal: no button for it on this shape
- Player, song, queue at 669x951-half-vertical: no button for it on this shape
- Player, song, queue at 669x951: no button for it on this shape
- Player, song, queue at 678x466: no button for it on this shape
- Player, song, queue at 692x717: no button for it on this shape
- Player, song, queue at 728x656: no button for it on this shape
- Player, song, queue at 752x835: no button for it on this shape
- Player, song, queue at 816x616: no button for it on this shape
- Player, song, queue at 832x384-larger: no button for it on this shape
- Player, song, queue at 832x384-simpler: no button for it on this shape
- Player, song, queue at 832x384: no button for it on this shape
- Player, song, queue at 951x669-flat-vertical: no button for it on this shape
- Player, song, queue at 951x669-half-horizontal: no button for it on this shape
- Player, song, queue at 951x669-half-vertical: no button for it on this shape
- Player, song, queue at 951x669: no button for it on this shape
