## send-songs

| Check | Result | Seen |
|---|---|---|
| a friend who has the song already can't be picked | pass |  |
| nobody picked is said in words | pass |  |
| everything in it is 44 px or more | pass |  |
| nothing in it slides sideways, with a very long name in the list | pass | 0 |
| it says who it went to | pass |  |
| song, both people and the words go out once | pass | [{"p_song":"00000000-0000-4000-8000-000000000702","p_to":["00000000-0000-4000-8000-000000000002","00000000-0000-4000-8000-000000006700"],"p_note":"Demo words: listen to the second verse"}] |
| and the picker closes | pass |  |
| a no is shown beside the person | pass |  |
| no friend by that name | pass |  |
| without friends it says how to get one | pass |  |
| signed out it leads to sign-in | pass | http://localhost:4173/auth?next=%2Fsongs%2F00000000-0000-4000-8000-000000000702 |
| a sent song has its name and a play button | pass |  |
| a song that is gone says so | pass |  |
| pressing it plays right there, and the button turns to Pause | pass | sound true |
| and pauses again | pass |  |
| the song waits above the words | pass |  |
| song and words go out together, once | pass | [{"p_song":"00000000-0000-4000-8000-000000000701","p_to":["00000000-0000-4000-8000-000000000002"],"p_note":"Demo words: this one too"}] |
| words alone still go as before | pass | {"sender_id":"00000000-0000-4000-8000-000000000001","recipient_id":"00000000-0000-4000-8000-000000000002","body":"Demo words only"} |
| the list of messages names the song | pass |  |
| an e-mail address asks for nobody | pass |  |
| typing @ and a few letters offers people | pass | DCDemo Creator@demo_creator |
| the names are in view and 44 px high | pass |  |
| Escape closes the names and keeps the words | pass |  |
| Enter puts the name in and sends nothing | pass | Demo: @demo_creator  |
| the comment goes out with the name in it | pass | [{"author_id":"00000000-0000-4000-8000-000000000001","body":"Demo: @demo_creator hear this","parent_id":null,"song_id":"00000000-0000-4000-8000-000000000701","post_id":null}] |
| a tagged name is a link to that person | pass |  |
| a tag made under an old handle shows and opens the new one | pass |  |
| a tap puts the name in, and the box keeps the cursor | pass | @demo_creator  |
| your own tag comes off | pass | https://lskrhgtxospgnjucjtdp.supabase.co/rest/v1/comment_tags?comment_id=eq.00000000-0000-4000-8000-000000001003&user_id=eq.00000000-0000-4000-8000-000000000001 |
| a tag alert leads to its comment | pass |  |
| the comment is open, in view and lit up | pass | {"top":420.75,"bottom":583.5,"h":844,"lit":true} |
| who may tag you is saved at once | pass | [{"user_id":"00000000-0000-4000-8000-000000000001","songs_from":"friends","tags_from":"following","likes_in_feed":true,"together_from":"friends","read_receipts":true,"updated_at":"2026-12-31T18:14:28.100Z"}] |
| 320x640: Send can be reached, nothing goes sideways | pass | sideways 0, reach true |
| 320x640: messages with songs fit | pass | 0 |
| 320x640: the names to tag fit | pass | 0 |
| 360x374: Send can be reached, nothing goes sideways | pass | sideways 0, reach true |
| 360x374: messages with songs fit | pass | 0 |
| 360x374: the names to tag fit | pass | 0 |
| 768x830: Send can be reached, nothing goes sideways | pass | sideways 0, reach true |
| 768x830: messages with songs fit | pass | 0 |
| 768x830: the names to tag fit | pass | 0 |
| 844x390: Send can be reached, nothing goes sideways | pass | sideways 0, reach true |
| 844x390: messages with songs fit | pass | 0 |
| 844x390: the names to tag fit | pass | 0 |
| song lists have a send button on a computer | pass | 3 |
| no errors on the pages | pass |  |
