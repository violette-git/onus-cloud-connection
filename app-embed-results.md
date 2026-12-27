## embed

| Check | Result | Seen |
|---|---|---|
| a song's player shows its title and artist | pass |  |
| it carries the tool and the artist's AI label | pass |  |
| row: nothing cut off or on top of something | pass |  |
| rowpaper: nothing cut off or on top of something | pass |  |
| small: nothing cut off or on top of something | pass |  |
| smallpaper: nothing cut off or on top of something | pass |  |
| card: nothing cut off or on top of something | pass |  |
| cardpaper: nothing cut off or on top of something | pass |  |
| narrow: nothing cut off or on top of something | pass |  |
| narrowsmall: nothing cut off or on top of something | pass |  |
| own: nothing cut off or on top of something | pass |  |
| ownrow: nothing cut off or on top of something | pass |  |
| hostile: nothing cut off or on top of something | pass |  |
| missing: nothing cut off or on top of something | pass |  |
| heavy: nothing cut off or on top of something | pass |  |
| heavyrow: nothing cut off or on top of something | pass |  |
| heavycard: nothing cut off or on top of something | pass |  |
| drift: nothing cut off or on top of something | pass |  |
| the site's own letters load | pass |  |
| nothing plays by itself | pass |  |
| play starts it | pass |  |
| the time moves | pass | 6 s |
| one play is counted after five seconds, with no page and no name | pass | [{"kind":"song_play","anon_id":"AHhLxvvFn8Z0_7GuQsT2kK","path":"/embed/song/:id","song_id":"00000000-0000-4000-8000-000000000702","props":{"player":"embed"}}] |
| the bar seeks with the keyboard | pass | 6 to 42 s |
| and with a press | pass | 139 s |
| pause stops it | pass |  |
| a song without a yes has no player, only a way to ONUS | pass |  |
| that way is the song's page, in its own tab | pass |  |
| hostile words stay words | pass |  |
| a missing song says so | pass |  |
| a station shows what is on | pass |  |
| a station has no seek bar | pass |  |
| the station plays at the live second | pass | 0:41 / 3:04 |
| a song that may not play here keeps its name | pass |  |
| quiet while the artist has not said yes | pass |  |
| the sound comes back by itself | pass | 0:01 / 1:30 |
| radio is not counted | pass | [{"kind":"song_play","anon_id":"AHhLxvvFn8Z0_7GuQsT2kK","path":"/embed/song/:id","song_id":"00000000-0000-4000-8000-000000000702","props":{"player":"embed"}}] |
| phone row: nothing cut off or on top of something | pass |  |
| phone small: nothing cut off or on top of something | pass |  |
| phone card: nothing cut off or on top of something | pass |  |
| phone own: nothing cut off or on top of something | pass |  |
| the players' own rules refuse nothing they need | pass |  |
| any site may frame it, and it loads only what it needs | pass | default-src 'none'; script-src 'sha256-6m/H6wXGvXxyWAlrbEUw8HLWjXE/Z8XlCwrai5nxQ7o='; style-src 'sha256-yyCBW6QFqcaVg8SqmlGaj51CO8zZYCbxlrA/4/aUm2k='; font-src 'self'; media-src 'self'; connect-src 'self' https://lskrhgtxospgnjucjtdp.supabase.co https://radio.onus.social; base-uri 'none'; form-actio |
| search engines skip it | pass |  |
| the page never holds the file's address | pass |  |
| the fonts are beside it | pass |  |
| oEmbed answers with the same player | pass | {"version":"1.0","type":"rich","provider_name":"ONUS","provider_url":"https://onus.social","title":"Demo song: Night Bus Home","author_name":"Demo Creator","author_url":"https://onus.social/u/demo_creator","thumbnail_url":"https://onus.social/og/song/00000000-0000-4000-8000-000000000702.png","thumbn |
| oEmbed refuses other addresses | pass |  |
| phone: the dialog gives the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| phone: the dialog fits | pass | {"x":16,"y":180.5,"width":358,"height":651.5} |
| phone: size and colors change the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702?theme=paper" width="100%" height="352" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| phone: copy works | pass |  |
| phone: Escape closes it | pass |  |
| flip: the dialog gives the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| flip: the dialog fits | pass | {"x":16,"y":66,"width":328,"height":296} |
| flip: Escape closes it | pass |  |
| fold: the dialog gives the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| fold: the dialog fits | pass | {"x":144,"y":91.75,"width":480,"height":651.5} |
| fold: Escape closes it | pass |  |
| wide: the dialog gives the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| wide: the dialog fits | pass | {"x":400,"y":124.25,"width":480,"height":651.5} |
| wide: size and colors change the code | pass | <iframe src="https://onus.social/embed/song/00000000-0000-4000-8000-000000000702?theme=paper" width="100%" height="352" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Demo song: Night Bus Home by Demo Creator on ONUS"></iframe> |
| wide: copy works | pass |  |
| wide: Escape closes it | pass |  |
| no code for a song whose artist has not said yes | pass |  |
| the artist gets the switch, off, and what it gives in plain words | pass |  |
| switched on, the code is there | pass |  |
| switched off, it is gone | pass |  |
| Settings has the switch | pass |  |
| the radio page gives the station that is on | pass | <iframe src="https://onus.social/embed/radio/heavy" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="ONUS Heavy, live from onus.social"></iframe> |
| and keeps what was picked while the clock runs | pass |  |
| the app's More sheet gives the station too | pass |  |
| no errors on the pages | pass |  |
