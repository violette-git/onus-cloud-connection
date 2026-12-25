## book: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Tap a song in a list | pass | one tap, sound after 6.7 s |
| Move to Library | pass | /library, at 5.4 s, -0.0 s lost |
| Move to Community | pass | /community, at 10.1 s, 0.1 s lost |
| Move to You | pass | /you, at 15.1 s, 0.1 s lost |
| Move to Listen | pass | /, at 19.4 s, -0.0 s lost |
| Move to Chat | pass | /chat, at 24.7 s, 0.1 s lost |
| Move to Explore again | pass | /explore, at 29.7 s, -0.0 s lost |
| Close the fold | pass | /explore, at 38.5 s, -0.0 s lost |
| Open the fold | pass | /explore, at 46.4 s, 0.1 s lost |
| Half fold | pass | /explore, at 55.0 s, -0.0 s lost |
| Turn it on its side | pass | /explore, at 68.1 s, 0.0 s lost |
| Listen on its side | pass | /, at 72.5 s, -0.2 s lost |
| Open the big player | pass | /player, at 80.7 s, 0.0 s lost |
| Pause in the small player | pass |  |
| Go on in the small player | pass |  |
| Tap another song | pass | one tap, sound after 5.0 s |
| Only one player at a time | pass |  |
| A song with a file takes over | pass | phone's player 3, other players 0 |
| Back to a song without a file | pass | one tap, sound after 3.9 s |
| The song with a file is quiet, and stays quiet | pass | phone's player 2 |
| The radio takes over | pass | phone's player 3, other players 0 |
| From the radio to a song without a file | pass | one tap, sound after 3.8 s |
| The radio is quiet, and stays quiet | pass | phone's player 0 |
| Close the small player | pass |  |
| Play on a song's own page | pass | one tap, sound after 3.4 s |
| The page points at the player | pass | ["Show the player for double it"] |
| After a pause in Suno's box the page claims nothing | pass | ["Show the player for double it"] |
| The page's button lights up the player | pass |  |
| Own file: playing, on its row | pass | page "Pause bird by xperimentalist", small player "Pause", phone 3 |
| Own file: paused in the small player, on its row | pass | page "Play bird by xperimentalist", small player "Play", phone 2 |
| Own file: paused, on its page | pass | page "Play bird", small player "Play", phone 2 |
| Own file: play from its page | pass | page "Pause bird", small player "Pause", phone 3 |
| Own file: paused in the small player, on its page | pass | page "Play bird", small player "Play", phone 2 |
| Own file: play from the phone's controls | pass | page "Pause bird", small player "Pause", phone 3 |
| Own file: pause from the phone's controls | pass | page "Play bird", small player "Play", phone 2 |
| Six more songs, one tap each | pass | 6 of 6 started, after 3.4, 4.7, 4.0, 3.9, 4.4, 4.0 s |
| The page was never loaded again | pass |  |

- the app's page answered after 6 s
- Another app in front for 20 s: the song went on 20 s of 20
- after coming back: playing
- Screen off for 20 s: the song went on 21 s of 21
- after coming back: playing
