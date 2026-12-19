(function() {
	// scripts/mock-ideas-b.mjs
	function ideasB({ uuid, iso, mini, byId, songs, ME, P2, P3 }) {
		const song = (id) => {
			const s = songs.find((x) => x.id === id);
			return s ? {
				...s,
				owner: mini(byId(s.owner_id))
			} : null;
		};
		const S1 = uuid(701);
		const S2 = uuid(702);
		const S4 = uuid(704);
		const links = [
			{
				id: uuid(3001),
				child_song_id: S2,
				parent_song_id: S1,
				parent_suno_url: null,
				kind: "remix",
				status: "pending",
				created_by: P2.id,
				note: "Demo note: I built the remix around your chorus.",
				mins: 30
			},
			{
				id: uuid(3002),
				child_song_id: S1,
				parent_song_id: null,
				parent_suno_url: `https://suno.com/song/${uuid(3999)}`,
				kind: "inspired_by",
				status: "confirmed",
				created_by: ME.id,
				note: null,
				mins: 600
			},
			{
				id: uuid(3003),
				child_song_id: S4,
				parent_song_id: S1,
				parent_suno_url: null,
				kind: "cover",
				status: "confirmed",
				created_by: P3.id,
				note: null,
				mins: 900
			}
		].map((l) => ({
			id: l.id,
			child_song_id: l.child_song_id,
			parent_song_id: l.parent_song_id,
			parent_suno_url: l.parent_suno_url,
			kind: l.kind,
			request_id: null,
			collab_id: null,
			note: l.note,
			status: l.status,
			created_by: l.created_by,
			created_at: iso(l.mins),
			decided_at: l.status === "pending" ? null : iso(l.mins - 5),
			creator: mini(byId(l.created_by)),
			child: song(l.child_song_id),
			parent: l.parent_song_id ? song(l.parent_song_id) : null
		}));
		const edge = (l, generation) => ({
			link_id: l.id,
			child_song_id: l.child_song_id,
			parent_song_id: l.parent_song_id,
			parent_suno_url: l.parent_suno_url,
			kind: l.kind,
			status: l.status,
			generation
		});
		const R1 = uuid(3101);
		const R2 = uuid(3102);
		const R3 = uuid(3103);
		const recipes = [
			{
				id: R1,
				author_id: ME.id,
				title: "Demo recipe: Porch light soul",
				style_prompt: "Demo style: warm tape soul, brushed drums, upright bass, close vocal, slow",
				structure_tags: [
					"[Intro]",
					"[Verse]",
					"[Chorus]",
					"[Bridge: whispered]",
					"[Outro]"
				],
				notes: "Demo notes: the third take kept the best harmony.",
				source_song_id: S1,
				share_lyrics: false,
				lyrics: null,
				parent_recipe_id: null,
				mins: 1200
			},
			{
				id: R2,
				author_id: P2.id,
				title: "Demo recipe: Night bus fork",
				style_prompt: "Demo style: warm tape soul, four on the floor, bright keys, close vocal",
				structure_tags: [
					"[Intro]",
					"[Verse]",
					"[Chorus]",
					"[Drop]",
					"[Outro]"
				],
				notes: "Demo notes: the third take kept the best harmony.",
				source_song_id: null,
				share_lyrics: false,
				lyrics: null,
				parent_recipe_id: R1,
				mins: 240
			},
			{
				id: R3,
				author_id: P3.id,
				title: "Demo recipe: Paper lanterns",
				style_prompt: "Demo style: soft folk, fingerpicked guitar, airy vocal",
				structure_tags: [],
				notes: null,
				source_song_id: null,
				share_lyrics: true,
				lyrics: "Demo lyric line one\nDemo lyric line two",
				parent_recipe_id: null,
				mins: 120
			}
		].map(({ mins, ...r }) => ({
			...r,
			created_at: iso(mins),
			updated_at: iso(mins),
			author: mini(byId(r.author_id))
		}));
		const recipeSongs = [{
			recipe_id: R1,
			song_id: S2,
			added_by: P2.id,
			created_at: iso(180),
			song: song(S2)
		}];
		const recipeStats = recipes.map((r) => ({
			recipe_id: r.id,
			yield_count: recipeSongs.filter((x) => x.recipe_id === r.id).length,
			fork_count: recipes.filter((f) => f.parent_recipe_id === r.id).length
		}));
		const norm = (tags) => [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].sort();
		const forkDiffs = recipes.filter((c) => c.parent_recipe_id).map((c) => {
			const p = recipes.find((x) => x.id === c.parent_recipe_id);
			const a = norm(c.structure_tags);
			const b = norm(p.structure_tags);
			return {
				fork_id: c.id,
				parent_id: p.id,
				fork_author_id: c.author_id,
				parent_author_id: p.author_id,
				parent_title: p.title,
				fork_title: c.title,
				parent_style_prompt: p.style_prompt,
				fork_style_prompt: c.style_prompt,
				style_changed: p.style_prompt !== c.style_prompt,
				parent_structure_tags: p.structure_tags,
				fork_structure_tags: c.structure_tags,
				tags_added: a.filter((t) => !b.includes(t)),
				tags_removed: b.filter((t) => !a.includes(t)),
				parent_notes: p.notes,
				fork_notes: c.notes,
				notes_changed: p.notes !== c.notes,
				forked_at: c.created_at
			};
		});
		const RL1 = uuid(3201);
		const RL2 = uuid(3202);
		const RL3 = uuid(3203);
		const RL4 = uuid(3204);
		const kinds6 = [
			"style_tag",
			"style_tag",
			"section_tag",
			"lyric_line",
			"lyric_line",
			"lyric_line"
		];
		const kinds4 = [
			"style_tag",
			"section_tag",
			"lyric_line",
			"lyric_line"
		];
		const relays = [
			{
				id: RL1,
				creator_id: P2.id,
				title: "Demo relay: midnight diner",
				piece_kinds: kinds6,
				status: "gathering",
				piece_count: 1,
				finisher_id: null,
				final_suno_url: null,
				mins: 90
			},
			{
				id: RL2,
				creator_id: P2.id,
				title: "Demo relay: rooftop garden",
				piece_kinds: kinds4,
				status: "revealed",
				piece_count: 4,
				finisher_id: P3.id,
				final_suno_url: `https://suno.com/song/${uuid(3998)}`,
				mins: 2400
			},
			{
				id: RL3,
				creator_id: P3.id,
				title: "Demo relay: train window",
				piece_kinds: kinds4,
				status: "finished",
				piece_count: 3,
				finisher_id: ME.id,
				final_suno_url: null,
				mins: 600
			},
			{
				id: RL4,
				creator_id: ME.id,
				title: "Demo relay: porch swing",
				piece_kinds: kinds4,
				status: "gathering",
				piece_count: 1,
				finisher_id: null,
				final_suno_url: null,
				mins: 50
			}
		].map(({ mins, ...r }) => ({
			...r,
			max_players: r.piece_kinds.length,
			created_at: iso(mins),
			finished_at: r.status === "gathering" ? null : iso(mins - 60),
			revealed_at: r.status === "revealed" ? iso(mins - 120) : null,
			creator: mini(byId(r.creator_id))
		}));
		const seat = (relay_id, user, mins) => ({
			relay_id,
			user_id: user.id,
			joined_at: iso(mins),
			user: mini(user)
		});
		const players = [
			seat(RL1, P2, 90),
			seat(RL1, ME, 80),
			seat(RL1, P3, 70),
			seat(RL2, P2, 2400),
			seat(RL2, ME, 2340),
			seat(RL2, P3, 2280),
			seat(RL3, P3, 600),
			seat(RL3, P2, 540),
			seat(RL3, ME, 480),
			seat(RL4, ME, 50),
			seat(RL4, P3, 40)
		];
		const piece = (relay_id, position, user, kind, text) => ({
			relay_id,
			position,
			user_id: user.id,
			kind,
			text,
			created_at: iso(30 - position),
			user: mini(user)
		});
		const tables = {
			song_links: links,
			recipes,
			recipe_songs: recipeSongs,
			recipe_stats: recipeStats,
			recipe_fork_diffs: forkDiffs,
			relays,
			relay_players: players,
			relay_pieces: [
				piece(RL1, 1, P2, "style_tag", "Demo piece: dusty tape soul"),
				piece(RL2, 1, P2, "style_tag", "Demo piece: bright brass, hand claps"),
				piece(RL2, 2, ME, "section_tag", "[Chorus: everyone sings]"),
				piece(RL2, 3, P3, "lyric_line", "Demo piece: tomatoes ripen on the roof"),
				piece(RL2, 4, P3, "lyric_line", "Demo piece: we water them at dawn"),
				piece(RL3, 1, P3, "style_tag", "Demo piece: rainy lo-fi, soft piano"),
				piece(RL3, 2, P2, "section_tag", "[Verse]"),
				piece(RL3, 3, ME, "lyric_line", "Demo piece: fields blur into a song"),
				piece(RL4, 1, ME, "style_tag", "Demo piece: creaky folk, banjo")
			]
		};
		const rpcs = {
			song_family: () => [
				edge(links[1], -1),
				edge(links[0], 1),
				edge(links[2], 1)
			],
			relay_previous_piece: () => [{
				relay_status: "gathering",
				your_turn: true,
				your_position: 2,
				next_kind: "style_tag",
				prev_position: 1,
				prev_kind: "style_tag",
				prev_text: "Demo piece: dusty tape soul"
			}]
		};
		const notifications = [
			{
				id: uuid(3301),
				user_id: ME.id,
				actor_id: P2.id,
				kind: "link_proposed",
				song_id: S2,
				mins: 25
			},
			{
				id: uuid(3302),
				user_id: ME.id,
				actor_id: P2.id,
				kind: "recipe_forked",
				recipe_id: R2,
				mins: 240
			},
			{
				id: uuid(3303),
				user_id: ME.id,
				actor_id: P2.id,
				kind: "relay_turn",
				relay_id: RL1,
				mins: 70
			}
		].map(({ mins, ...n }) => ({
			song_id: null,
			post_id: null,
			topic_id: null,
			request_id: null,
			collab_id: null,
			recipe_id: null,
			relay_id: null,
			...n,
			read_at: null,
			created_at: iso(mins),
			actor: mini(byId(n.actor_id))
		}));
		const missing = "11111111-2222-4333-8444-555555555555";
		return {
			tables,
			rpcs,
			notifications,
			mockRoutes: [
				[
					"song-family",
					`/songs/${S1}/family`,
					"Demo song: Night Bus Home is a remix of this song"
				],
				[
					"song-family-add",
					`/songs/${S1}/family?add=1`,
					"Where is the parent song?"
				],
				[
					"song-family-other",
					`/songs/${S2}/family`,
					"Family tree"
				],
				[
					"song-detail-family",
					`/songs/${S1}`,
					"Name a parent song"
				],
				[
					"song-detail-recipe",
					`/songs/${S2}`,
					"Demo recipe: Porch light soul"
				],
				[
					"recipes",
					"/recipes",
					"Demo recipe: Paper lanterns"
				],
				[
					"recipes-used",
					"/recipes?sort=used",
					"Demo recipe: Porch light soul"
				],
				[
					"recipes-mine",
					"/recipes?sort=mine",
					"Demo recipe: Porch light soul"
				],
				[
					"recipes-search-none",
					"/recipes?q=zzzzqq",
					"No recipes match that search"
				],
				[
					"recipe-new",
					"/recipes/new",
					"Share a prompt recipe"
				],
				[
					"recipe-new-from-song",
					`/recipes/new?song=${S1}`,
					"The song this recipe made"
				],
				[
					"recipe-detail",
					`/recipes/${R1}`,
					"Demo recipe: Night bus fork"
				],
				[
					"recipe-detail-fork",
					`/recipes/${R2}`,
					"What changed from Demo recipe: Porch light soul"
				],
				[
					"recipe-detail-lyrics",
					`/recipes/${R3}`,
					"Demo lyric line one"
				],
				[
					"recipe-edit",
					`/recipes/${R1}?edit=1`,
					"Edit your recipe"
				],
				[
					"recipe-missing",
					`/recipes/${missing}`,
					"Recipe not found"
				],
				[
					"relays",
					"/relays",
					"Demo relay: midnight diner"
				],
				[
					"relays-finished",
					"/relays?status=finished",
					"Demo relay: train window"
				],
				[
					"relays-revealed",
					"/relays?status=revealed",
					"Demo relay: rooftop garden"
				],
				[
					"relay-new",
					"/relays/new",
					"Start a prompt relay"
				],
				[
					"relay-my-turn",
					`/relays/${RL1}`,
					"Your turn: piece 2"
				],
				[
					"relay-starter-waiting",
					`/relays/${RL4}`,
					"Your piece is in"
				],
				[
					"relay-finish",
					`/relays/${RL3}`,
					"Your turn: make the song"
				],
				[
					"relay-revealed",
					`/relays/${RL2}`,
					"Demo piece: tomatoes ripen on the roof"
				],
				[
					"relay-missing",
					`/relays/${missing}`,
					"Relay not found"
				],
				[
					"make",
					"/make",
					"Make songs with other people"
				],
				[
					"notifications-ideas-b",
					"/notifications",
					"Waiting for you"
				]
			],
			liveRoutes: [
				["song-family", `/songs/${missing}/family`],
				["recipes", "/recipes"],
				["recipe-new", "/recipes/new"],
				["recipe-detail", `/recipes/${missing}`],
				["relays", "/relays"],
				["relay-new", "/relays/new"],
				["relay-detail", `/relays/${missing}`],
				["make", "/make"]
			]
		};
	}
	// scripts/mock-ideas-gifts.mjs
	function ideasGifts({ uuid, iso, mini, byId, ME, P2, P3 }) {
		const ahead = (days) => new Date(Date.now() + days * 864e5).toISOString();
		const T_OPEN = "demoOpenToken0000000000000000000000000000001";
		const T_LOCKED = "demoLockedToken00000000000000000000000000002";
		const seals = [
			{
				id: uuid(2001),
				token: "demoReactedToken0000000000000000000000000003",
				recipient_name: "Demo Sister",
				title: "Demo sealed song: Porch Light for June",
				lyric_line: "Demo lyric: the porch light stays on for you",
				message: "Demo message: happy birthday. I made this one just for you.",
				unlock_at: iso(4320),
				opened_at: iso(2880),
				mins: 14400,
				n: 2901
			},
			{
				id: uuid(2002),
				token: T_LOCKED,
				recipient_name: "Demo Nephew",
				title: "Demo sealed song: For your eighteenth",
				lyric_line: null,
				message: "Demo message: open this on your birthday.",
				unlock_at: ahead(1825),
				opened_at: null,
				mins: 1440,
				n: 2902
			},
			{
				id: uuid(2003),
				token: T_OPEN,
				recipient_name: "Demo Friend",
				title: "Demo sealed song: Night Bus Home",
				lyric_line: "Demo lyric: we sang the whole way home",
				message: "Demo message: for every late ride.",
				unlock_at: null,
				opened_at: null,
				mins: 60,
				n: 2903
			}
		].map((s) => ({
			id: s.id,
			creator_id: ME.id,
			request_id: null,
			recipient_name: s.recipient_name,
			token: s.token,
			title: s.title,
			lyric_line: s.lyric_line,
			suno_url: `https://suno.com/song/${uuid(s.n)}`,
			message: s.message,
			unlock_at: s.unlock_at,
			opened_at: s.opened_at,
			created_at: iso(s.mins),
			updated_at: iso(s.mins)
		}));
		const sealReactions = [{
			seal_id: uuid(2001),
			creator_id: ME.id,
			reaction: "🥹 Demo: cried at the bridge",
			from_name: "Demo Sister",
			song_title: seals[0].title,
			show_on_profile: true,
			created_at: iso(1440),
			updated_at: iso(1440)
		}];
		/** What open_seal() returns for a token and a stage. */
		const openSeal = ({ p_token, p_stage } = {}) => {
			const s = seals.find((x) => x.token === p_token);
			if (!s) return [];
			const me = byId(s.creator_id);
			const base = {
				unlock_at: s.unlock_at,
				recipient_name: s.recipient_name,
				creator_handle: me.handle,
				creator_display_name: me.display_name
			};
			if (s.unlock_at && new Date(s.unlock_at).getTime() > Date.now()) return [{
				...base,
				locked: true,
				stage: 0,
				title: null,
				message: null,
				lyric_line: null,
				suno_url: null,
				reaction: null
			}];
			const stage = Math.min(Math.max(Number(p_stage) || 1, 1), 3);
			const reaction = sealReactions.find((r) => r.seal_id === s.id)?.reaction ?? null;
			return [{
				...base,
				locked: false,
				stage,
				title: s.title,
				message: s.message,
				lyric_line: stage >= 2 ? s.lyric_line : null,
				suno_url: stage >= 3 ? s.suno_url : null,
				reaction
			}];
		};
		const pots = [
			{
				request_id: uuid(101),
				goal_tokens: 200,
				deadline: null,
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(102),
				goal_tokens: 150,
				deadline: ahead(10),
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(103),
				goal_tokens: 300,
				deadline: null,
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(104),
				goal_tokens: 60,
				deadline: null,
				closed_at: iso(12),
				status: "delivered"
			}
		];
		const pledges = [
			{
				n: 2101,
				request_id: uuid(101),
				user: P2,
				tokens: 50,
				memory: "Demo memory: she sang in the car every summer."
			},
			{
				n: 2102,
				request_id: uuid(101),
				user: P3,
				tokens: 40,
				memory: "Demo memory: her dog Biscuit howls at the radio."
			},
			{
				n: 2103,
				request_id: uuid(101),
				user: ME,
				tokens: 30,
				memory: null
			},
			{
				n: 2104,
				request_id: uuid(102),
				user: P2,
				tokens: 30,
				memory: "Demo memory: they met at a karaoke night."
			},
			{
				n: 2105,
				request_id: uuid(103),
				user: ME,
				tokens: 25,
				memory: "Demo memory: the launch party ran out of chairs."
			},
			{
				n: 2106,
				request_id: uuid(104),
				user: P3,
				tokens: 20,
				memory: "Demo memory: lo-fi on rainy Sundays."
			},
			{
				n: 2107,
				request_id: uuid(104),
				user: ME,
				tokens: 10,
				memory: null
			}
		].map((p, i) => ({
			id: uuid(p.n),
			request_id: p.request_id,
			user_id: p.user.id,
			tokens: p.tokens,
			memory: p.memory,
			created_at: iso(60 * (10 - i)),
			updated_at: iso(60 * (10 - i)),
			user: mini(byId(p.user.id))
		}));
		const sum = (id) => pledges.filter((p) => p.request_id === id).reduce((a, p) => a + p.tokens, 0);
		const cnt = (id) => pledges.filter((p) => p.request_id === id).length;
		const requestPots = pots.map((p) => ({
			request_id: p.request_id,
			goal_tokens: p.goal_tokens,
			deadline: p.deadline,
			pledged_tokens: sum(p.request_id),
			pledge_count: cnt(p.request_id),
			closed_at: p.closed_at,
			created_at: iso(1440)
		}));
		const tables = {
			seals,
			seal_reactions: sealReactions,
			request_pots: requestPots,
			request_pot_progress: requestPots.map((p) => {
				const status = pots.find((x) => x.request_id === p.request_id).status;
				return {
					...p,
					percent_of_goal: Math.round(1e3 * p.pledged_tokens / p.goal_tokens) / 10,
					is_open: p.closed_at === null && (p.deadline === null || new Date(p.deadline).getTime() > Date.now()) && ["open", "in_progress"].includes(status)
				};
			}),
			pledges,
			request_contributors: pledges.filter((p) => p.request_id === uuid(104)).map((p) => {
				const pr = byId(p.user_id);
				return {
					request_id: p.request_id,
					user_id: p.user_id,
					handle: pr.handle,
					display_name: pr.display_name,
					avatar_url: pr.avatar_url,
					created_at: iso(12)
				};
			})
		};
		const rpcs = {
			open_seal: openSeal,
			react_to_seal: () => null,
			rotate_seal_link: () => "demoRotatedToken000000000000000000000000000004"
		};
		const notifications = [{
			id: uuid(2201),
			actor_id: null,
			kind: "seal_reaction",
			seal_id: uuid(2001),
			request_id: null,
			mins: 35
		}, {
			id: uuid(2202),
			actor_id: P2.id,
			kind: "pledge_added",
			seal_id: null,
			request_id: uuid(101),
			mins: 45
		}].map(({ mins, ...n }) => ({
			user_id: ME.id,
			song_id: null,
			post_id: null,
			topic_id: null,
			collab_id: null,
			...n,
			read_at: null,
			created_at: iso(mins),
			actor: n.actor_id ? mini(byId(n.actor_id)) : null
		}));
		const missing = "11111111-2222-4333-8444-555555555555";
		const missingToken = "demoMissingToken000000000000000000000000000009";
		return {
			tables,
			rpcs,
			notifications,
			mockRoutes: [
				[
					"seals",
					"/seals",
					"Demo: cried at the bridge"
				],
				[
					"seals-locked-row",
					"/seals",
					"Demo Nephew"
				],
				[
					"seals-new",
					"/seals/new",
					"Seal a song as a gift"
				],
				[
					"seals-new-from-song",
					`/seals/new?song=${uuid(701)}`,
					"From your song Demo song: Porch Light."
				],
				[
					"seal-edit",
					`/seals/${uuid(2002)}/edit`,
					"Edit the sealed song for Demo Nephew"
				],
				[
					"seal-edit-missing",
					`/seals/${missing}/edit`,
					"Sealed song not found"
				],
				[
					"sealed-open",
					`/sealed/${T_OPEN}`,
					"Demo You made you a song."
				],
				[
					"sealed-locked",
					`/sealed/${T_LOCKED}`,
					"This song opens on"
				],
				[
					"sealed-missing",
					`/sealed/${missingToken}`,
					"This link does not work"
				],
				[
					"sealed-short",
					"/sealed/abc",
					"This link does not work"
				],
				[
					"profile-own-reactions",
					`/u/${ME.handle}`,
					"From people who got a sealed song"
				],
				[
					"song-detail-seal",
					`/songs/${uuid(701)}`,
					"Seal this song"
				],
				[
					"requests-chip-in-badge",
					"/requests",
					"A group song: people can pledge song tokens and a memory."
				],
				[
					"request-chip-in-requester",
					`/requests/${uuid(101)}`,
					"120 of 200 song tokens pledged by 3 people"
				],
				[
					"request-chip-in-memories",
					`/requests/${uuid(101)}`,
					"Demo memory: her dog Biscuit howls at the radio."
				],
				[
					"request-chip-in-pledge",
					`/requests/${uuid(102)}`,
					"A pledge is a promise of song tokens"
				],
				[
					"request-chip-in-mine",
					`/requests/${uuid(103)}`,
					"Your pledge"
				],
				[
					"request-made-with",
					`/requests/${uuid(104)}`,
					"Made with"
				],
				[
					"song-made-with",
					`/songs/${uuid(705)}`,
					"Everyone who chipped in"
				],
				[
					"notifications-gifts-seal",
					"/notifications",
					"you sealed a song for sent a reaction to"
				],
				[
					"notifications-gifts-pledge",
					"/notifications",
					"pledged song tokens and a memory to your Chip-In request"
				],
				[
					"help-gifts",
					"/help",
					"Unwrap"
				],
				[
					"make-gifts",
					"/make",
					"Sealed songs"
				]
			],
			liveRoutes: [
				["seals", "/seals"],
				["seals-new", "/seals/new"],
				["seal-edit", `/seals/${missing}/edit`],
				["sealed", `/sealed/${missingToken}`]
			]
		};
	}
	// scripts/mock-convo.mjs
	function mock_convo({ uuid, iso, songs, ME, P2, P3, P4, comments = [], songLikes = [] }) {
		const P4id = P4?.id ?? uuid(4);
		const commentVotes = [
			{
				comment_id: uuid(1001),
				user_id: ME.id,
				value: 1
			},
			{
				comment_id: uuid(1001),
				user_id: P3.id,
				value: 1
			},
			{
				comment_id: uuid(1001),
				user_id: P4id,
				value: 1
			},
			{
				comment_id: uuid(1004),
				user_id: P3.id,
				value: 1
			},
			{
				comment_id: uuid(1006),
				user_id: ME.id,
				value: 1
			},
			{
				comment_id: uuid(1008),
				user_id: ME.id,
				value: -1
			},
			{
				comment_id: uuid(1008),
				user_id: P2.id,
				value: 1
			},
			{
				comment_id: uuid(1009),
				user_id: P3.id,
				value: 1
			},
			{
				comment_id: uuid(1011),
				user_id: ME.id,
				value: -1
			}
		].map((v) => ({
			...v,
			created_at: iso(30)
		}));
		const extra = {
			[uuid(1001)]: {
				ups: 9,
				downs: 1
			},
			[uuid(1002)]: {
				ups: 3,
				downs: 0
			},
			[uuid(1007)]: {
				ups: 12,
				downs: 4
			},
			[uuid(1008)]: {
				ups: 2,
				downs: 1
			},
			[uuid(1010)]: {
				ups: 1,
				downs: 0
			},
			[uuid(1011)]: {
				ups: 0,
				downs: 5
			}
		};
		const commentScores = comments.map((c) => {
			const rows = commentVotes.filter((v) => v.comment_id === c.id);
			const base = {
				ups: rows.filter((v) => v.value === 1).length,
				downs: rows.filter((v) => v.value === -1).length
			};
			const e = extra[c.id];
			return {
				comment_id: c.id,
				ups: Math.max(base.ups, e?.ups ?? 0),
				downs: Math.max(base.downs, e?.downs ?? 0)
			};
		});
		const reactions = [
			{
				target_type: "comment",
				target_id: uuid(1001),
				user_id: ME.id,
				emoji: "❤️"
			},
			{
				target_type: "song",
				target_id: uuid(701),
				user_id: ME.id,
				emoji: "🎧"
			},
			{
				target_type: "song",
				target_id: uuid(702),
				user_id: ME.id,
				emoji: "🤯"
			}
		].map((r) => ({
			...r,
			created_at: iso(25)
		}));
		const reactionCounts = [
			{
				target_type: "comment",
				target_id: uuid(1001),
				emoji: "❤️",
				n: 3
			},
			{
				target_type: "comment",
				target_id: uuid(1001),
				emoji: "🤯",
				n: 1
			},
			{
				target_type: "comment",
				target_id: uuid(1005),
				emoji: "😂",
				n: 2
			},
			{
				target_type: "comment",
				target_id: uuid(1009),
				emoji: "🎧",
				n: 1
			},
			{
				target_type: "song",
				target_id: uuid(701),
				emoji: "🎧",
				n: 4
			},
			{
				target_type: "song",
				target_id: uuid(701),
				emoji: "❤️",
				n: 2
			},
			{
				target_type: "song",
				target_id: uuid(701),
				emoji: "👏",
				n: 1
			},
			{
				target_type: "song",
				target_id: uuid(702),
				emoji: "🤯",
				n: 1
			}
		];
		const songDislikes = [{
			song_id: uuid(702),
			user_id: P3.id,
			created_at: iso(200)
		}];
		const heatVotes = [
			{
				user_id: ME.id,
				song_id: uuid(702),
				given_at: iso(180)
			},
			{
				user_id: P2.id,
				song_id: uuid(701),
				given_at: iso(1800)
			},
			{
				user_id: P3.id,
				song_id: uuid(701),
				given_at: iso(3e3)
			}
		];
		const count = (rows, pred) => rows.filter(pred).length;
		return {
			tables: {
				comment_votes: commentVotes,
				comment_scores: commentScores,
				reactions,
				reaction_counts: reactionCounts,
				song_dislikes: songDislikes,
				heat_votes: heatVotes,
				song_conversation_stats: songs.map((s) => ({
					song_id: s.id,
					like_count: count(songLikes, (l) => l.song_id === s.id),
					dislike_count: count(songDislikes, (d) => d.song_id === s.id),
					comment_count: count(comments, (c) => c.song_id === s.id),
					reaction_count: reactionCounts.filter((r) => r.target_type === "song" && r.target_id === s.id).reduce((n, r) => n + r.n, 0),
					heat_count: count(heatVotes, (h) => h.song_id === s.id)
				}))
			},
			rpcs: {
				set_song_vote: (args) => Number(args?.p_value ?? 0),
				give_heat: () => (/* @__PURE__ */ new Date()).toISOString()
			},
			mockRoutes: [
				[
					"song-convo-tree",
					`/songs/${uuid(701)}`,
					"Demo reply: that is the best kind."
				],
				[
					"song-convo-sort",
					`/songs/${uuid(701)}`,
					"Best"
				],
				[
					"song-convo-votebar",
					`/songs/${uuid(701)}`,
					"Dislike"
				],
				[
					"song-convo-heat-elsewhere",
					`/songs/${uuid(701)}`,
					"Your heat is on"
				],
				[
					"song-convo-heat-here",
					`/songs/${uuid(702)}`,
					"Your heat"
				]
			],
			liveRoutes: [],
			notifications: []
		};
	}
	// scripts/mock-trending.mjs
	function mock_trending({ uuid, songs }) {
		const known = new Set(songs.map((s) => s.id));
		const demoHot = [
			{
				song_id: uuid(702),
				score: "61.842",
				like_count: 9,
				dislike_count: 1,
				comment_count: 4,
				heat_count: 2
			},
			{
				song_id: uuid(703),
				score: "31.207",
				like_count: 3,
				dislike_count: 0,
				comment_count: 2,
				heat_count: 1
			},
			{
				song_id: uuid(701),
				score: "8.5",
				like_count: 5,
				dislike_count: 0,
				comment_count: 2,
				heat_count: 0
			},
			{
				song_id: uuid(704),
				score: "2.25",
				like_count: 2,
				dislike_count: 1,
				comment_count: 1,
				heat_count: 0
			},
			{
				song_id: uuid(705),
				score: "0.75",
				like_count: 1,
				dislike_count: 0,
				comment_count: 0,
				heat_count: 0
			}
		].filter((r) => known.has(r.song_id));
		const hot_songs = (args = {}) => {
			const limit = Math.max(1, Math.min(Number(args.p_limit ?? 20) || 20, 100));
			return demoHot.slice(0, limit);
		};
		return {
			tables: {},
			rpcs: { hot_songs },
			mockRoutes: [[
				"explore-trending-hot",
				"/explore",
				"How trending works"
			], [
				"home-trending-now",
				"/",
				"Trending now"
			]],
			liveRoutes: [],
			notifications: []
		};
	}
	const STORAGE_KEY = "sb-lskrhgtxospgnjucjtdp-auth-token";
	const now = Date.now();
	const iso = (minsAgo) => (/* @__PURE__ */ new Date(now - minsAgo * 6e4)).toISOString();
	const day = (daysAhead) => new Date(now + daysAhead * 864e5).toISOString().slice(0, 10);
	const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
	const ME = {
		id: uuid(1),
		handle: "demo_you",
		display_name: "Demo You",
		avatar_url: null,
		suno_handle: "demo.you"
	};
	const P2 = {
		id: uuid(2),
		handle: "demo_creator",
		display_name: "Demo Creator",
		avatar_url: null,
		suno_handle: "demo.creator"
	};
	const P3 = {
		id: uuid(3),
		handle: "demo_listener",
		display_name: "Demo Listener",
		avatar_url: null,
		suno_handle: null
	};
	const P4 = {
		id: uuid(4),
		handle: "demo_newcomer",
		display_name: "Demo Newcomer",
		avatar_url: null,
		suno_handle: null
	};
	const fullProfile = (p, extra = {}) => ({
		...p,
		bio: "Demo profile used only for local checks.",
		genres: [
			"Pop",
			"R&B",
			"Lo-fi"
		],
		skills: ["Songwriting", "Vocals"],
		open_to_requests: true,
		open_to_collabs: true,
		created_at: iso(57600),
		banner_url: null,
		location: null,
		links: [],
		accent: "violet",
		pinned_song_id: null,
		...extra
	});
	const profiles = [
		fullProfile(ME, {
			location: "Demo City",
			links: ["https://example.com/demo", "https://www.youtube.com/@demo"],
			accent: "teal",
			pinned_song_id: uuid(701)
		}),
		fullProfile(P2, {
			accent: "amber",
			accent_custom: "#2b4a8c",
			genres: [
				"Soul",
				"Lo-fi",
				"House"
			],
			created_at: iso(28800)
		}),
		fullProfile(P3, {
			open_to_requests: false,
			accent: "mono",
			created_at: iso(14400)
		}),
		fullProfile(P4, {
			bio: null,
			genres: ["Rock"],
			open_to_requests: false,
			open_to_collabs: false,
			created_at: iso(300)
		})
	];
	profiles[0];
	const byId = (id) => profiles.find((p) => p.id === id);
	const mini = (p) => p ? {
		id: p.id,
		handle: p.handle,
		display_name: p.display_name,
		avatar_url: p.avatar_url,
		suno_handle: p.suno_handle
	} : null;
	const card = (p) => p ? {
		...mini(p),
		bio: p.bio,
		genres: p.genres,
		open_to_requests: p.open_to_requests,
		open_to_collabs: p.open_to_collabs,
		created_at: p.created_at
	} : null;
	const requests = [
		{
			id: uuid(101),
			requester_id: ME.id,
			title: "Demo request: a birthday song for my sister",
			brief: "Demo brief. She loves 90s R&B and road trips.\nPlease mention her dog.",
			occasion: "Birthday",
			genres: ["R&B", "Pop"],
			mood: "Warm, playful",
			budget_tokens: 40,
			deadline: day(9),
			status: "open",
			creator_id: null
		},
		{
			id: uuid(102),
			requester_id: P3.id,
			title: "Demo request: first dance song",
			brief: "Demo brief for a slow first dance.",
			occasion: "Wedding",
			genres: ["Soul", "Indie"],
			mood: "Tender",
			budget_tokens: null,
			deadline: null,
			status: "open",
			creator_id: null
		},
		{
			id: uuid(103),
			requester_id: P3.id,
			title: "Demo request: team launch anthem with a very long title to test wrapping",
			brief: "Demo brief.",
			occasion: "Product launch",
			genres: [
				"Electronic",
				"House",
				"Pop",
				"Cinematic",
				"Rock"
			],
			mood: "Big",
			budget_tokens: 125,
			deadline: day(3),
			status: "open",
			creator_id: null
		},
		{
			id: uuid(104),
			requester_id: ME.id,
			title: "Demo request: delivered example",
			brief: "Demo brief for a delivered request.",
			occasion: null,
			genres: ["Lo-fi"],
			mood: null,
			budget_tokens: 25,
			deadline: null,
			status: "delivered",
			creator_id: P2.id
		}
	].map((r, i) => ({
		...r,
		created_at: iso(30 + i * 180),
		updated_at: iso(10)
	}));
	const pitches = [{
		id: uuid(201),
		request_id: uuid(101),
		creator_id: P2.id,
		message: "Demo pitch. I would build it around a road trip chorus.",
		price_tokens: 35,
		sample_url: "https://suno.com/song/" + uuid(901),
		status: "pending",
		created_at: iso(20)
	}, {
		id: uuid(202),
		request_id: uuid(101),
		creator_id: P3.id,
		message: "Demo pitch with no price or sample.",
		price_tokens: null,
		sample_url: null,
		status: "pending",
		created_at: iso(15)
	}];
	const deliveries = [{
		id: uuid(301),
		request_id: uuid(104),
		creator_id: P2.id,
		suno_url: "https://suno.com/song/" + uuid(902),
		suno_song_id: uuid(902),
		note: "Demo delivery note.",
		created_at: iso(12)
	}, {
		id: uuid(302),
		request_id: uuid(104),
		creator_id: P2.id,
		suno_url: "https://suno.com/s/demoShort",
		suno_song_id: null,
		note: null,
		created_at: iso(300)
	}];
	const collabs = [{
		id: uuid(401),
		author_id: P2.id,
		title: "Demo collab: need a soulful hook",
		description: "Demo description for a lo-fi track that needs vocals.",
		looking_for: ["Vocals", "Lyrics"],
		genres: ["Lo-fi", "Soul"],
		suno_url: "https://suno.com/song/" + uuid(903),
		status: "open"
	}, {
		id: uuid(402),
		author_id: ME.id,
		title: "Demo collab: cover art for an EP",
		description: "Demo description for cover art.",
		looking_for: ["Cover art"],
		genres: ["Indie"],
		suno_url: null,
		status: "open"
	}].map((c, i) => ({
		...c,
		created_at: iso(45 + i * 200)
	}));
	const collabReplies = [{
		id: uuid(501),
		post_id: uuid(401),
		author_id: ME.id,
		message: "Demo reply. I can try a hook.",
		suno_url: "https://suno.com/s/demoReply",
		created_at: iso(5)
	}];
	const messages = [
		{
			id: uuid(601),
			sender_id: P2.id,
			recipient_id: ME.id,
			body: "Demo message: thanks for picking my pitch!",
			created_at: iso(90),
			read_at: iso(80)
		},
		{
			id: uuid(602),
			sender_id: ME.id,
			recipient_id: P2.id,
			body: "Demo reply: can you make the chorus a bit longer?",
			created_at: iso(60),
			read_at: null
		},
		{
			id: uuid(603),
			sender_id: P3.id,
			recipient_id: ME.id,
			body: "Demo unread message.",
			created_at: iso(4),
			read_at: null
		}
	];
	const songs = [
		{
			id: uuid(701),
			owner_id: ME.id,
			n: 911,
			title: "Demo song: Porch Light",
			description: "Demo description. Written on a slow Sunday.",
			genres: ["Soul", "Lo-fi"],
			mins: 4320
		},
		{
			id: uuid(702),
			owner_id: P2.id,
			n: 912,
			title: "Demo song: Night Bus Home",
			description: null,
			genres: ["House", "Electronic"],
			mins: 1800
		},
		{
			id: uuid(703),
			owner_id: P2.id,
			n: 913,
			title: "Demo song: Paper Boats",
			description: "Demo description for a gentle folk tune.",
			genres: ["Folk"],
			mins: 300
		},
		{
			id: uuid(704),
			owner_id: P3.id,
			n: 914,
			title: "Demo song with a deliberately long title to test how rows truncate on phones",
			description: null,
			genres: ["Pop", "R&B"],
			mins: 25
		},
		{
			id: uuid(705),
			owner_id: P2.id,
			n: 902,
			title: "Demo song: Chip-In birthday song",
			description: null,
			genres: ["Lo-fi"],
			mins: 17280
		}
	].map((s) => ({
		id: s.id,
		owner_id: s.owner_id,
		suno_url: `https://suno.com/song/${uuid(s.n)}`,
		suno_song_id: uuid(s.n),
		title: s.title,
		description: s.description,
		genres: s.genres,
		created_at: iso(s.mins)
	}));
	const songWithOwner = (s) => s ? {
		...s,
		owner: mini(byId(s.owner_id))
	} : null;
	const posts = [
		{
			id: uuid(801),
			author_id: P2.id,
			body: "Demo post: finally finished the bridge on this one. Headphones recommended.",
			song_id: uuid(702),
			mins: 40,
			edited_at: null
		},
		{
			id: uuid(802),
			author_id: ME.id,
			body: "Demo post: what prompt tricks do you use to keep vocals dry?",
			song_id: null,
			mins: 420,
			edited_at: iso(360)
		},
		{
			id: uuid(803),
			author_id: P3.id,
			body: "Demo post from yesterday.",
			song_id: null,
			mins: 1560,
			edited_at: null
		}
	].map((p) => ({
		id: p.id,
		author_id: p.author_id,
		body: p.body,
		song_id: p.song_id,
		created_at: iso(p.mins),
		edited_at: p.edited_at
	}));
	const comments = [
		{
			id: uuid(1001),
			author_id: P2.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: null,
			body: "Demo comment: love the chord change at the end.",
			created_at: iso(120)
		},
		{
			id: uuid(1002),
			author_id: ME.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1001),
			body: "Demo reply: thank you!",
			created_at: iso(100)
		},
		{
			id: uuid(1003),
			author_id: P3.id,
			song_id: null,
			post_id: uuid(801),
			parent_id: null,
			body: "Demo comment on a post.",
			created_at: iso(30)
		},
		{
			id: uuid(1004),
			author_id: P2.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1002),
			body: "Demo reply: was the key change on purpose or a happy accident?",
			created_at: iso(95)
		},
		{
			id: uuid(1005),
			author_id: ME.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1004),
			body: "Demo reply: a happy accident. I kept the take because of it.",
			created_at: iso(90)
		},
		{
			id: uuid(1006),
			author_id: P3.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1005),
			body: "Demo reply: that is the best kind.",
			created_at: iso(80)
		},
		{
			id: uuid(1007),
			author_id: P3.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1001),
			body: "Demo reply: same here, the last chorus hits hard.",
			created_at: iso(70)
		},
		{
			id: uuid(1008),
			author_id: P3.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: null,
			body: "Demo comment: the vocals sit a little low in the mix for me.",
			created_at: iso(60)
		},
		{
			id: uuid(1009),
			author_id: P2.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: uuid(1008),
			body: "Demo reply: try it on headphones, it opens up.",
			created_at: iso(50)
		},
		{
			id: uuid(1010),
			author_id: P4.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: null,
			body: "Demo comment: first time hearing this, added it to my late night list.",
			created_at: iso(20)
		},
		{
			id: uuid(1011),
			author_id: P4.id,
			song_id: uuid(701),
			post_id: null,
			parent_id: null,
			body: "Demo comment: buried by downvotes, so it starts folded.",
			created_at: iso(10)
		}
	];
	const songLikes = [{
		song_id: uuid(702),
		user_id: ME.id
	}, {
		song_id: uuid(701),
		user_id: P2.id
	}];
	const postLikes = [{
		post_id: uuid(801),
		user_id: ME.id
	}];
	const follows = [
		{
			follower_id: ME.id,
			followee_id: P2.id
		},
		{
			follower_id: P2.id,
			followee_id: ME.id
		},
		{
			follower_id: P3.id,
			followee_id: ME.id
		}
	];
	const genreFollows = [{
		user_id: ME.id,
		genre: "Soul"
	}, {
		user_id: ME.id,
		genre: "Demo genre"
	}];
	const playlists = [{
		id: uuid(1101),
		owner_id: ME.id,
		title: "Demo playlist: late night",
		description: "Demo description for a playlist.",
		created_at: iso(1440)
	}, {
		id: uuid(1102),
		owner_id: ME.id,
		title: "Demo playlist: empty",
		description: null,
		created_at: iso(120)
	}];
	const playlistSongs = [
		{
			playlist_id: uuid(1101),
			song_id: uuid(702),
			position: 1
		},
		{
			playlist_id: uuid(1101),
			song_id: uuid(701),
			position: 2
		},
		{
			playlist_id: uuid(1101),
			song_id: uuid(704),
			position: 3
		}
	];
	const videos = [{
		id: uuid(1201),
		owner_id: ME.id,
		title: "Demo video: visualizer",
		youtube_id: "aqz-KE-bpKQ",
		created_at: iso(3e3)
	}];
	const topics = [{
		id: uuid(1301),
		author_id: P2.id,
		category: "prompts",
		title: "Demo topic: style tags that keep vocals upfront",
		body: "Demo body. Share what works for you.",
		song_id: uuid(702),
		created_at: iso(1800),
		last_activity_at: iso(20),
		reply_count: 2
	}, {
		id: uuid(1302),
		author_id: ME.id,
		category: "feedback",
		title: "Demo topic: is my mix too bright?",
		body: "Demo body asking for feedback.",
		song_id: null,
		created_at: iso(3e3),
		last_activity_at: iso(2940),
		reply_count: 0
	}];
	const forumReplies = [{
		id: uuid(1401),
		topic_id: uuid(1301),
		author_id: ME.id,
		body: "Demo forum reply.",
		created_at: iso(60)
	}, {
		id: uuid(1402),
		topic_id: uuid(1301),
		author_id: P3.id,
		body: "Another demo forum reply.",
		created_at: iso(20)
	}];
	const notifications = [
		{
			id: uuid(1501),
			user_id: ME.id,
			actor_id: P2.id,
			kind: "song_like",
			song_id: uuid(701),
			post_id: null,
			topic_id: null,
			request_id: null,
			collab_id: null,
			read_at: null,
			created_at: iso(15)
		},
		{
			id: uuid(1502),
			user_id: ME.id,
			actor_id: P3.id,
			kind: "follow",
			song_id: null,
			post_id: null,
			topic_id: null,
			request_id: null,
			collab_id: null,
			read_at: null,
			created_at: iso(50)
		},
		{
			id: uuid(1503),
			user_id: ME.id,
			actor_id: P2.id,
			kind: "pitch",
			song_id: null,
			post_id: null,
			topic_id: null,
			request_id: uuid(101),
			collab_id: null,
			read_at: iso(1800),
			created_at: iso(1860)
		},
		{
			id: uuid(1504),
			user_id: ME.id,
			actor_id: P3.id,
			kind: "forum_reply",
			song_id: null,
			post_id: null,
			topic_id: uuid(1302),
			request_id: null,
			collab_id: null,
			read_at: iso(2400),
			created_at: iso(2460)
		}
	];
	const count = (rows, pred) => rows.filter(pred).length;
	const songStats = songs.map((s) => ({
		song_id: s.id,
		like_count: count(songLikes, (l) => l.song_id === s.id),
		comment_count: count(comments, (c) => c.song_id === s.id)
	}));
	const postStats = posts.map((p) => ({
		post_id: p.id,
		like_count: count(postLikes, (l) => l.post_id === p.id),
		comment_count: count(comments, (c) => c.post_id === p.id)
	}));
	const profileStats = profiles.map((p) => ({
		profile_id: p.id,
		follower_count: count(follows, (f) => f.followee_id === p.id),
		following_count: count(follows, (f) => f.follower_id === p.id),
		song_count: count(songs, (s) => s.owner_id === p.id)
	}));
	const IDEAS_B = ideasB({
		uuid,
		iso,
		mini,
		byId,
		songs,
		ME,
		P2,
		P3
	});
	const GIFTS = ideasGifts({
		uuid,
		iso,
		mini,
		byId,
		ME,
		P2,
		P3
	});
	const CONVO = mock_convo({
		uuid,
		iso,
		mini,
		byId,
		songs,
		ME,
		P2,
		P3,
		P4,
		comments,
		songLikes
	});
	const TREND = mock_trending({
		uuid,
		iso,
		mini,
		byId,
		songs,
		ME,
		P2,
		P3
	});
	const songUrl = (n) => `https://suno.com/song/${uuid(n)}`;
	const lineupRows = [
		{
			id: uuid(1601),
			creator_id: P2.id,
			title: "Demo lineup: which take of Porch Light should I keep?",
			prompt: "Demo prompt: warm soul, brushed drums, late night porch.",
			status: "open",
			closes_at: iso(-1800),
			winner_take_id: null,
			song_id: null,
			vote_count: 2,
			created_at: iso(300),
			closed_at: null
		},
		{
			id: uuid(1602),
			creator_id: P2.id,
			title: "Demo lineup: closed example",
			prompt: "Demo prompt for a closed lineup.",
			status: "closed",
			closes_at: null,
			winner_take_id: uuid(1613),
			song_id: uuid(703),
			vote_count: 2,
			created_at: iso(3e3),
			closed_at: iso(120)
		},
		{
			id: uuid(1603),
			creator_id: ME.id,
			title: "Demo lineup: my own lineup",
			prompt: "Demo prompt for my own lineup.",
			status: "open",
			closes_at: null,
			winner_take_id: null,
			song_id: null,
			vote_count: 3,
			created_at: iso(180),
			closed_at: null
		}
	];
	const lineupTakes = [
		{
			id: uuid(1611),
			lineup_id: uuid(1601),
			suno_url: songUrl(1911),
			label: "Demo label: slow",
			position: 1
		},
		{
			id: uuid(1612),
			lineup_id: uuid(1601),
			suno_url: songUrl(1912),
			label: null,
			position: 2
		},
		{
			id: uuid(1613),
			lineup_id: uuid(1602),
			suno_url: songUrl(1913),
			label: "Demo label: the keeper",
			position: 1
		},
		{
			id: uuid(1614),
			lineup_id: uuid(1602),
			suno_url: songUrl(1914),
			label: "Demo label: brighter",
			position: 2
		},
		{
			id: uuid(1615),
			lineup_id: uuid(1602),
			suno_url: songUrl(1915),
			label: null,
			position: 3
		},
		{
			id: uuid(1616),
			lineup_id: uuid(1603),
			suno_url: songUrl(1916),
			label: "Demo label: first try",
			position: 1
		},
		{
			id: uuid(1617),
			lineup_id: uuid(1603),
			suno_url: songUrl(1917),
			label: null,
			position: 2
		}
	].map((t) => ({
		...t,
		created_at: iso(300)
	}));
	const lineupVotes = [
		{
			lineup_id: uuid(1601),
			voter_id: ME.id,
			take_id: uuid(1611),
			reason: "Demo reason: the slower one breathes."
		},
		{
			lineup_id: uuid(1602),
			voter_id: P3.id,
			take_id: uuid(1613),
			reason: "Demo reason: the chorus lands harder."
		},
		{
			lineup_id: uuid(1602),
			voter_id: ME.id,
			take_id: uuid(1614),
			reason: null
		}
	].map((v) => ({
		...v,
		created_at: iso(60),
		updated_at: iso(60)
	}));
	const lineupTallies = lineupTakes.filter((t) => t.lineup_id === uuid(1602)).map((t) => ({
		lineup_id: t.lineup_id,
		take_id: t.id,
		position: t.position,
		label: t.label,
		suno_url: t.suno_url,
		votes: count(lineupVotes, (v) => v.take_id === t.id),
		is_winner: t.id === uuid(1613)
	}));
	const accidentRows = [{
		id: uuid(1701),
		song_id: uuid(701),
		marked_by: P2.id,
		at_seconds: 83,
		kind: "key_change",
		note: "Demo accident: the whole band jumps up a key.",
		creator_verdict: null,
		creator_prompt_note: null,
		verdict_at: null
	}, {
		id: uuid(1702),
		song_id: uuid(702),
		marked_by: ME.id,
		at_seconds: 145,
		kind: "stray_ad_lib",
		note: "Demo accident: a little laugh before the drop.",
		creator_verdict: "pure_accident",
		creator_prompt_note: "Demo prompt note: I only asked for dry vocals.",
		verdict_at: iso(30)
	}].map((a) => ({
		...a,
		created_at: iso(120)
	}));
	const accidentVotes = [
		{
			accident_id: uuid(1701),
			user_id: ME.id,
			created_at: iso(20)
		},
		{
			accident_id: uuid(1702),
			user_id: P3.id,
			created_at: iso(20)
		},
		{
			accident_id: uuid(1702),
			user_id: P2.id,
			created_at: iso(20)
		}
	];
	const caseRows = [
		{
			id: uuid(1801),
			creator_id: P2.id,
			title: "Demo case: guess my lo-fi prompt",
			song_id: uuid(702),
			suno_url: songUrl(912),
			reveal_at: iso(-2880),
			status: "open",
			guess_count: 4,
			revealed_at: null
		},
		{
			id: uuid(1802),
			creator_id: P2.id,
			title: "Demo case: revealed example",
			song_id: null,
			suno_url: songUrl(1922),
			reveal_at: iso(180),
			status: "revealed",
			guess_count: 2,
			revealed_at: iso(180)
		},
		{
			id: uuid(1803),
			creator_id: ME.id,
			title: "Demo case: my own case",
			song_id: uuid(701),
			suno_url: songUrl(911),
			reveal_at: iso(-300),
			status: "open",
			guess_count: 0,
			revealed_at: null
		}
	].map((c) => ({
		...c,
		created_at: iso(600)
	}));
	const caseSecrets = [
		{
			case_id: uuid(1801),
			true_tags: ["lo-fi", "piano"],
			true_prompt: null
		},
		{
			case_id: uuid(1802),
			true_tags: [
				"soul",
				"female vocals",
				"piano"
			],
			true_prompt: "Demo true prompt: soul, female vocals, piano, rainy."
		},
		{
			case_id: uuid(1803),
			true_tags: ["soul", "lo-fi"],
			true_prompt: "Demo secret prompt for my case."
		}
	];
	const caseGuesses = [{
		case_id: uuid(1801),
		guesser_id: ME.id,
		tags: ["lo-fi", "synth"],
		created_at: iso(30),
		updated_at: iso(30)
	}];
	const caseScores = [{
		case_id: uuid(1802),
		guesser_id: ME.id,
		tags: [
			"piano",
			"soul",
			"synth"
		],
		hits: ["piano", "soul"],
		score: 2,
		total_tags: 3,
		created_at: iso(240)
	}, {
		case_id: uuid(1802),
		guesser_id: P3.id,
		tags: ["piano"],
		hits: ["piano"],
		score: 1,
		total_tags: 3,
		created_at: iso(300)
	}];
	const ideasCNotifications = [
		{
			id: uuid(1505),
			kind: "lineup_closed",
			actor_id: P2.id,
			lineup_id: uuid(1602),
			song_id: null,
			case_id: null,
			mins: 100
		},
		{
			id: uuid(1506),
			kind: "accident_marked",
			actor_id: P2.id,
			lineup_id: null,
			song_id: uuid(701),
			case_id: null,
			mins: 110
		},
		{
			id: uuid(1507),
			kind: "case_revealed",
			actor_id: P2.id,
			lineup_id: null,
			song_id: null,
			case_id: uuid(1802),
			mins: 120
		}
	].map((n) => ({
		id: n.id,
		user_id: ME.id,
		actor_id: n.actor_id,
		kind: n.kind,
		song_id: n.song_id,
		post_id: null,
		topic_id: null,
		request_id: null,
		collab_id: null,
		lineup_id: n.lineup_id,
		case_id: n.case_id,
		read_at: iso(n.mins - 5),
		created_at: iso(n.mins)
	}));
	notifications.push(...ideasCNotifications);
	const weatherTakes = [
		[
			"morning",
			931,
			"Demo take: brighter, more guitar"
		],
		[
			"afternoon",
			932,
			null
		],
		[
			"evening",
			933,
			"Demo take: slower"
		],
		[
			"late_night",
			934,
			"Demo take: just piano"
		],
		[
			"rain",
			935,
			null
		]
	].map(([moment, n, label], i) => ({
		id: uuid(2101 + i),
		song_id: uuid(703),
		moment,
		suno_url: songUrl(n),
		suno_song_id: uuid(n),
		label,
		position: i + 1,
		created_at: iso(60),
		updated_at: iso(60)
	}));
	const radioTrack = (n, songId, title, handle, ms) => ({
		id: uuid(2200 + n),
		song_id: songId,
		title,
		handle,
		audio_key: `radio/${String(n).repeat(32).slice(0, 32)}.mp3`,
		content_type: "audio/mpeg",
		duration_ms: ms,
		first_upload: n === 3,
		explicit: n === 1,
		car_audio_key: null
	});
	const RADIO_TRACKS = [
		radioTrack(1, uuid(702), "Demo song: Night Bus Home", P2.handle, 184e3),
		radioTrack(2, uuid(701), "Demo song: Porch Light", ME.handle, 151e3),
		radioTrack(3, uuid(703), "Demo song: Paper Boats", P2.handle, 203e3)
	];
	function radioNow() {
		const t = Date.now();
		const items = [];
		let at = t - 61e3 - 7e3;
		let id = 2301;
		const lines = [
			"Settle in. This is Demo song: Night Bus Home, from @demo_creator.",
			"That was Demo song: Night Bus Home from @demo_creator. Now, Demo song: Porch Light by @demo_you.",
			"First time on the air for @demo_creator. This is Demo song: Paper Boats. Welcome to the station."
		];
		RADIO_TRACKS.forEach((tr, i) => {
			items.push({
				id: id++,
				kind: "host",
				starts_ms: at,
				ends_ms: at + 7e3,
				line: lines[i],
				track: tr
			});
			at += 7e3;
			items.push({
				id: id++,
				kind: "song",
				starts_ms: at,
				ends_ms: at + tr.duration_ms,
				line: lines[i],
				track: tr
			});
			at += tr.duration_ms;
		});
		return {
			server_now_ms: t,
			on_air: true,
			track_count: RADIO_TRACKS.length,
			host: { name: "Vesper" },
			items: items.filter((x) => x.ends_ms > t)
		};
	}
	const songFileRow = (n, songId, uploader, title, ms, extra = {}) => ({
		id: uuid(2200 + n),
		song_id: songId,
		uploader_id: uploader,
		status: "active",
		on_radio: true,
		explicit: false,
		duration_ms: ms,
		content_type: "audio/mpeg",
		byte_size: 48e5,
		car_r2_key: null,
		car_byte_size: null,
		created_at: iso(90),
		song: {
			id: songId,
			title
		},
		...extra
	});
	const radioTracksMine = [songFileRow(2, uuid(701), ME.id, "Demo song: Porch Light", 151e3, {
		content_type: "audio/mp4",
		car_r2_key: `radio/${"2".repeat(32)}.mp3`,
		car_byte_size: 24e5
	}), songFileRow(1, uuid(702), P2.id, "Demo song: Night Bus Home", 184e3, { explicit: true })];
	const featuredRow = (n, profileId, position, item) => {
		const song = item.kind === "song" ? songs.find((x) => x.id === item.id) : null;
		const video = item.kind === "video" ? videos.find((x) => x.id === item.id) : null;
		return {
			feature_id: uuid(2400 + n),
			profile_id: profileId,
			position,
			kind: item.kind,
			song_id: song?.id ?? null,
			video_id: video?.id ?? null,
			title: (song ?? video).title,
			suno_url: song?.suno_url ?? null,
			suno_song_id: song?.suno_song_id ?? null,
			description: song?.description ?? null,
			genres: song?.genres ?? null,
			youtube_id: video?.youtube_id ?? null,
			item_created_at: (song ?? video).created_at
		};
	};
	const profileFeatured = [
		featuredRow(1, ME.id, 1, {
			kind: "song",
			id: uuid(701)
		}),
		featuredRow(2, ME.id, 2, {
			kind: "video",
			id: uuid(1201)
		}),
		featuredRow(3, P2.id, 1, {
			kind: "song",
			id: uuid(703)
		}),
		featuredRow(4, P2.id, 2, {
			kind: "song",
			id: uuid(702)
		}),
		featuredRow(5, P2.id, 3, {
			kind: "song",
			id: uuid(705)
		})
	];
	const collaboratorRow = (p, counts, mins) => ({
		collaborator_id: p.id,
		handle: p.handle,
		display_name: p.display_name,
		avatar_url: p.avatar_url,
		bio: byId(p.id).bio,
		genres: byId(p.id).genres,
		open_to_requests: byId(p.id).open_to_requests,
		open_to_collabs: byId(p.id).open_to_collabs,
		request_count: 0,
		relay_count: 0,
		song_link_count: 0,
		...counts,
		last_worked_at: iso(mins)
	});
	const COLLABORATORS = {
		[ME.id]: [collaboratorRow(P2, { request_count: 1 }, 10), collaboratorRow(P3, { song_link_count: 1 }, 895)],
		[P2.id]: [collaboratorRow(ME, { request_count: 1 }, 10), collaboratorRow(P3, { relay_count: 1 }, 2340)],
		[P3.id]: [collaboratorRow(P2, { relay_count: 1 }, 2340), collaboratorRow(ME, { song_link_count: 1 }, 895)]
	};
	const tables = {
		profiles,
		song_requests: requests.map((r) => ({
			...r,
			requester: mini(byId(r.requester_id)),
			creator: mini(byId(r.creator_id))
		})),
		request_pitches: pitches.map((p) => ({
			...p,
			creator: mini(byId(p.creator_id))
		})),
		deliveries: deliveries.map((d) => {
			const r = requests.find((x) => x.id === d.request_id);
			return {
				...d,
				creator: mini(P2),
				request: {
					id: r.id,
					title: r.title,
					status: r.status
				}
			};
		}),
		collab_posts: collabs.map((c) => ({
			...c,
			author: mini(byId(c.author_id))
		})),
		collab_replies: collabReplies.map((r) => ({
			...r,
			author: mini(byId(r.author_id))
		})),
		messages: messages.map((m) => ({
			...m,
			sender: mini(byId(m.sender_id)),
			recipient: mini(byId(m.recipient_id))
		})),
		songs: songs.map(songWithOwner),
		posts: posts.map((p) => ({
			...p,
			author: mini(byId(p.author_id)),
			song: songWithOwner(songs.find((s) => s.id === p.song_id))
		})),
		comments: comments.map((c) => ({
			...c,
			author: mini(byId(c.author_id))
		})),
		song_likes: songLikes,
		post_likes: postLikes,
		follows: follows.map((f) => ({
			...f,
			follower: card(byId(f.follower_id)),
			followee: card(byId(f.followee_id))
		})),
		genre_follows: genreFollows,
		playlists: playlists.map((p) => ({
			...p,
			owner: mini(byId(p.owner_id))
		})),
		playlist_songs: playlistSongs.map((ps) => ({
			...ps,
			song: songWithOwner(songs.find((s) => s.id === ps.song_id))
		})),
		videos,
		forum_topics: topics.map((t) => ({
			...t,
			author: mini(byId(t.author_id)),
			song: songWithOwner(songs.find((s) => s.id === t.song_id))
		})),
		forum_replies: forumReplies.map((r) => ({
			...r,
			author: mini(byId(r.author_id))
		})),
		notifications: [
			...notifications.map((n) => ({
				...n,
				actor: mini(byId(n.actor_id))
			})),
			...IDEAS_B.notifications,
			...GIFTS.notifications
		].sort((a, b) => b.created_at.localeCompare(a.created_at)),
		song_stats: songStats,
		post_stats: postStats,
		profile_stats: profileStats,
		...IDEAS_B.tables,
		lineups: lineupRows.map((l) => ({
			...l,
			creator: mini(byId(l.creator_id))
		})),
		lineup_takes: lineupTakes,
		lineup_votes: lineupVotes.map((v) => ({
			...v,
			voter: mini(byId(v.voter_id))
		})),
		lineup_tallies: lineupTallies,
		accidents: accidentRows.map((a) => ({
			...a,
			marker: mini(byId(a.marked_by))
		})),
		accident_votes: accidentVotes,
		accident_vault: accidentRows.map((a) => {
			const s = songs.find((x) => x.id === a.song_id);
			return {
				...a,
				song_title: s.title,
				song_owner_id: s.owner_id,
				suno_url: s.suno_url,
				metoo_count: count(accidentVotes, (v) => v.accident_id === a.id)
			};
		}),
		detective_cases: caseRows.map((c) => ({
			...c,
			creator: mini(byId(c.creator_id))
		})),
		detective_case_secrets: caseSecrets,
		detective_guesses: caseGuesses,
		detective_scores: caseScores,
		song_weather_takes: weatherTakes,
		radio_tracks: radioTracksMine,
		radio_reports: [],
		profile_featured: profileFeatured,
		...GIFTS.tables,
		...CONVO.tables,
		...TREND.tables
	};
	const rpcs = {
		trending_songs: () => [{
			song_id: uuid(702),
			recent_likes: 1
		}, {
			song_id: uuid(701),
			recent_likes: 1
		}],
		...IDEAS_B.rpcs,
		...GIFTS.rpcs,
		...CONVO.rpcs,
		...TREND.rpcs,
		radio_now: () => radioNow(),
		profile_collaborators: (args) => COLLABORATORS[args.p_profile] ?? [],
		set_profile_features: (args) => Array.isArray(args.p_items) ? args.p_items.length : 0,
		lineup_ballot: () => lineupTakes.filter((t) => t.lineup_id === uuid(1601)).reverse().map((t, i) => ({
			take_id: t.id,
			letter: String.fromCharCode(65 + i),
			suno_url: t.suno_url,
			is_my_vote: lineupVotes.some((v) => v.take_id === t.id && v.voter_id === ME.id)
		})),
		home_feed: () => posts.filter((p) => p.author_id === ME.id || follows.some((f) => f.follower_id === ME.id && f.followee_id === p.author_id)).sort((a, b) => b.created_at.localeCompare(a.created_at))
	};
	const unquote = (s) => s.replace(/^"|"$/g, "");
	const likeTest = (value, pattern) => String(value ?? "").toLowerCase().includes(pattern.replace(/[%*]/g, "").toLowerCase());
	function testCondition(row, cond) {
		const [col, op, ...rest] = cond.split(".");
		const v = rest.join(".");
		if (op === "eq") return String(row[col]) === v;
		if (op === "ilike") return likeTest(row[col], v);
		return false;
	}
	function applyFilters(rows, params) {
		let out = rows;
		for (const [key, raw] of params) {
			if ([
				"select",
				"order",
				"limit",
				"offset"
			].includes(key)) continue;
			if (key === "or") {
				const inner = raw.replace(/^\(|\)$/g, "");
				const groups = inner.includes("and(") ? [...inner.matchAll(/and\(([^)]*)\)/g)].map((m) => m[1].split(",")) : inner.split(",").map((c) => [c]);
				out = out.filter((r) => groups.some((g) => g.every((c) => testCondition(r, c))));
				continue;
			}
			const [op, ...rest] = raw.split(".");
			const val = rest.join(".");
			if (op === "eq") out = out.filter((r) => String(r[key]).toLowerCase() === val.toLowerCase());
			else if (op === "neq") out = out.filter((r) => String(r[key]) !== val);
			else if (op === "is" && val === "null") out = out.filter((r) => r[key] == null);
			else if (op === "in") {
				const want = val.replace(/^\(|\)$/g, "").split(",").map(unquote);
				out = out.filter((r) => want.includes(String(r[key])));
			} else if (op === "cs") {
				const want = val.replace(/^\{|\}$/g, "").split(",").map(unquote);
				out = out.filter((r) => want.every((w) => (r[key] ?? []).some((x) => x.toLowerCase() === w.toLowerCase())));
			} else if (op === "ilike") out = out.filter((r) => likeTest(r[key], val));
		}
		const order = params.get("order");
		if (order) {
			const [col, dir = "asc"] = order.split(",")[0].split(".");
			out = [...out].sort((a, b) => {
				const x = a[col];
				const y = b[col];
				const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""));
				return dir === "desc" ? -c : c;
			});
		}
		const offset = Number(params.get("offset") ?? 0);
		const limit = Number(params.get("limit") ?? 1e3);
		return out.slice(offset, offset + limit);
	}
	const CORS = {
		"access-control-allow-origin": "*",
		"access-control-allow-headers": "*",
		"access-control-expose-headers": "content-range"
	};
	/**
	* Answer one Supabase request. Returns { status, headers, body } where body is a JSON string or null.
	* Writes succeed without changing the fixtures.
	*/
	function mockRest(method, urlString, accept = "", user = ME, body = null) {
		const url = new URL(urlString);
		const json = (status, data, extra = {}) => ({
			status,
			headers: {
				...CORS,
				"content-type": "application/json",
				...extra
			},
			body: JSON.stringify(data)
		});
		if (method === "OPTIONS") return {
			status: 204,
			headers: CORS,
			body: null
		};
		if (url.pathname.startsWith("/auth/v1/user")) return json(200, user);
		if (url.pathname.startsWith("/auth/v1/")) return json(200, {});
		if (url.pathname.startsWith("/rest/v1/rpc/")) {
			const name = url.pathname.replace("/rest/v1/rpc/", "");
			const fn = rpcs[name];
			let args = {};
			try {
				args = body ? JSON.parse(body) : Object.fromEntries(url.searchParams);
			} catch {
				args = {};
			}
			return json(200, fn ? fn(args) : null);
		}
		const table = url.pathname.replace("/rest/v1/", "");
		const rows = applyFilters(tables[table] ?? [], url.searchParams);
		const range = { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
		if (method === "HEAD") return {
			status: 200,
			headers: {
				...CORS,
				...range
			},
			body: null
		};
		if (method !== "GET") return json(201, { id: uuid(999) });
		return json(200, accept.includes("vnd.pgrst.object") ? rows[0] ?? null : rows, range);
	}
	function fakeSession() {
		const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
		const exp = Math.floor(now / 1e3) + 86400;
		return {
			access_token: `${b64({
				alg: "HS256",
				typ: "JWT"
			})}.${b64({
				sub: ME.id,
				exp,
				role: "authenticated",
				aud: "authenticated",
				email: "demo@example.com"
			})}.demo`,
			token_type: "bearer",
			expires_in: 86400,
			expires_at: exp,
			refresh_token: "demo-refresh",
			user: {
				id: ME.id,
				aud: "authenticated",
				role: "authenticated",
				email: "demo@example.com",
				app_metadata: {},
				user_metadata: {},
				created_at: iso(57600)
			}
		};
	}
	[
		`${uuid(701)}`,
		`${uuid(702)}`,
		`${uuid(801)}`,
		`${uuid(1101)}`,
		`${uuid(1102)}`,
		`${uuid(1301)}`,
		`${ME.handle}`,
		`${ME.handle}`,
		`${ME.handle}`,
		`${ME.handle}`,
		`${P2.handle}`,
		`${P2.handle}`,
		`${ME.handle}`,
		`${ME.handle}`,
		`${uuid(101)}`,
		`${uuid(104)}`,
		`${uuid(102)}`,
		`${uuid(401)}`,
		`${P2.handle}`,
		...IDEAS_B.mockRoutes,
		`${uuid(1601)}`,
		`${uuid(1603)}`,
		`${uuid(1602)}`,
		`${uuid(701)}`,
		`${uuid(702)}`,
		`${uuid(1801)}`,
		`${uuid(1803)}`,
		`${uuid(1802)}`,
		`${uuid(703)}`,
		`${uuid(701)}`,
		`${uuid(701)}`,
		`${uuid(702)}`,
		`${ME.handle}`,
		`${P2.handle}`,
		`${ME.handle}`,
		`${P2.handle}`,
		...GIFTS.mockRoutes,
		...CONVO.mockRoutes,
		...TREND.mockRoutes
	];
	[
		...IDEAS_B.liveRoutes,
		...GIFTS.liveRoutes,
		...CONVO.liveRoutes,
		...TREND.liveRoutes
	];
	// src/radio/audio.ts
	const byte = (b, i) => b[i] ?? 0;
	const ascii = (b, at, n) => {
		let s = "";
		for (let i = 0; i < n && at + i < b.length; i++) s += String.fromCharCode(byte(b, at + i));
		return s;
	};
	const u32 = (b, at) => (byte(b, at) << 24 >>> 0) + (byte(b, at + 1) << 16) + (byte(b, at + 2) << 8) + byte(b, at + 3);
	const BITRATES_V1_L3 = [
		0,
		32,
		40,
		48,
		56,
		64,
		80,
		96,
		112,
		128,
		160,
		192,
		224,
		256,
		320
	];
	const BITRATES_V2_L3 = [
		0,
		8,
		16,
		24,
		32,
		40,
		48,
		56,
		64,
		80,
		96,
		112,
		128,
		144,
		160
	];
	const RATES = {
		3: [
			44100,
			48e3,
			32e3
		],
		2: [
			22050,
			24e3,
			16e3
		],
		0: [
			11025,
			12e3,
			8e3
		]
	};
	/** A layer III frame header at `at`, or null. */
	function mpegFrame(b, at) {
		if (at + 4 > b.length || byte(b, at) !== 255 || (byte(b, at + 1) & 224) !== 224) return null;
		const v = byte(b, at + 1) >> 3 & 3;
		const layer = byte(b, at + 1) >> 1 & 3;
		const bi = byte(b, at + 2) >> 4 & 15;
		const si = byte(b, at + 2) >> 2 & 3;
		if (v === 1 || layer !== 1 || bi === 0 || bi === 15 || si === 3) return null;
		const v1 = v === 3;
		const bitrate = ((v1 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bi] ?? 0) * 1e3;
		const sampleRate = RATES[v]?.[si] ?? 0;
		if (!bitrate || !sampleRate) return null;
		const samples = v1 ? 1152 : 576;
		const padding = byte(b, at + 2) >> 1 & 1;
		const length = Math.floor(samples / 8 * bitrate / sampleRate) + padding;
		return {
			version: v1 ? 1 : 2,
			sampleRate,
			bitrate,
			samples,
			mono: (byte(b, at + 3) >> 6 & 3) === 3,
			length
		};
	}
	function id3Length(b) {
		if (ascii(b, 0, 3) !== "ID3" || b.length < 10) return 0;
		return 10 + ((byte(b, 6) & 127) << 21 | (byte(b, 7) & 127) << 14 | (byte(b, 8) & 127) << 7 | byte(b, 9) & 127) + (byte(b, 5) & 16 ? 10 : 0);
	}
	function sniffMp3(b) {
		const start = id3Length(b);
		const limit = Math.min(b.length - 4, start + 65536);
		for (let at = start; at < limit; at++) {
			const f = mpegFrame(b, at);
			if (!f) continue;
			const next = mpegFrame(b, at + f.length);
			if (!next || next.sampleRate !== f.sampleRate || next.version !== f.version) continue;
			return {
				type: "audio/mpeg",
				ext: "mp3",
				...mp3Duration(b, at, f)
			};
		}
		return null;
	}
	function mp3Duration(b, at, f) {
		const side = f.version === 1 ? f.mono ? 17 : 32 : f.mono ? 9 : 17;
		const x = at + 4 + side;
		const tag = ascii(b, x, 4);
		if ((tag === "Xing" || tag === "Info") && u32(b, x + 4) & 1) {
			const frames = u32(b, x + 8);
			if (frames > 0) return {
				durationMs: Math.round(frames * f.samples * 1e3 / f.sampleRate),
				exact: true
			};
		}
		if (ascii(b, at + 36, 4) === "VBRI") {
			const frames = u32(b, at + 36 + 14);
			if (frames > 0) return {
				durationMs: Math.round(frames * f.samples * 1e3 / f.sampleRate),
				exact: true
			};
		}
		let end = b.length;
		if (end >= 128 && ascii(b, end - 128, 3) === "TAG") end -= 128;
		const audio = end - at;
		if (audio <= 0) return {
			durationMs: null,
			exact: false
		};
		return {
			durationMs: Math.round(audio * 8 * 1e3 / f.bitrate),
			exact: false
		};
	}
	const M4A_BRANDS = /* @__PURE__ */ new Set([
		"M4A ",
		"M4B ",
		"mp42",
		"mp41",
		"isom",
		"iso2",
		"iso4",
		"iso5",
		"iso6",
		"dash",
		"3gp6",
		"f4a "
	]);
	function boxes(b, from, to) {
		const out = [];
		let at = from;
		while (at + 8 <= to && out.length < 512) {
			let size = u32(b, at);
			let body = at + 8;
			if (size === 1) {
				if (at + 16 > to) break;
				size = u32(b, at + 8) * 2 ** 32 + u32(b, at + 12);
				body = at + 16;
			} else if (size === 0) size = to - at;
			if (size < body - at || at + size > to) break;
			out.push({
				type: ascii(b, at + 4, 4),
				start: at,
				body,
				end: at + size
			});
			at += size;
		}
		return out;
	}
	function sniffM4a(b) {
		if (ascii(b, 4, 4) !== "ftyp" || !M4A_BRANDS.has(ascii(b, 8, 4))) return null;
		const moov = boxes(b, 0, b.length).find((x) => x.type === "moov");
		if (!moov) return null;
		let sound = false;
		for (const trak of boxes(b, moov.body, moov.end).filter((x) => x.type === "trak")) {
			const mdia = boxes(b, trak.body, trak.end).find((x) => x.type === "mdia");
			const hdlr = mdia && boxes(b, mdia.body, mdia.end).find((x) => x.type === "hdlr");
			const handler = hdlr ? ascii(b, hdlr.body + 8, 4) : "";
			if (handler === "vide") return null;
			if (handler === "soun") sound = true;
		}
		if (!sound) return null;
		const mvhd = boxes(b, moov.body, moov.end).find((x) => x.type === "mvhd");
		let durationMs = null;
		if (mvhd) {
			const v = byte(b, mvhd.body);
			const scale = v === 1 ? u32(b, mvhd.body + 20) : u32(b, mvhd.body + 12);
			const dur = v === 1 ? u32(b, mvhd.body + 24) * 2 ** 32 + u32(b, mvhd.body + 28) : u32(b, mvhd.body + 16);
			if (scale > 0 && dur > 0 && dur !== 0xffffffff) durationMs = Math.round(dur * 1e3 / scale);
		}
		return {
			type: "audio/mp4",
			ext: "m4a",
			durationMs,
			exact: durationMs !== null
		};
	}
	const le16 = (b, at) => byte(b, at) | byte(b, at + 1) << 8;
	const le32 = (b, at) => le16(b, at) + le16(b, at + 2) * 65536 >>> 0;
	/** PCM (1), IEEE float (3) and WAVE_FORMAT_EXTENSIBLE (0xFFFE, PCM or float inside). */
	const WAV_FORMATS = /* @__PURE__ */ new Set([
		1,
		3,
		65534
	]);
	/** A RIFF/WAVE file with a plain PCM or float fmt chunk and a data chunk; its length comes from the data size. */
	function sniffWav(b) {
		if (b.length < 44 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WAVE") return null;
		let at = 12;
		let fmt = null;
		for (let n = 0; at + 8 <= b.length && n < 64; n++) {
			const id = ascii(b, at, 4);
			const size = le32(b, at + 4);
			const body = at + 8;
			if (id === "fmt ") {
				if (size < 16 || body + 16 > b.length) return null;
				fmt = {
					format: le16(b, body),
					channels: le16(b, body + 2),
					rate: le32(b, body + 4),
					byteRate: le32(b, body + 8),
					align: le16(b, body + 12),
					bits: le16(b, body + 14)
				};
			} else if (id === "data") {
				if (!fmt) return null;
				const f = fmt;
				if (!WAV_FORMATS.has(f.format) || f.channels < 1 || f.channels > 8) return null;
				if (f.rate < 8e3 || f.rate > 192e3 || ![
					8,
					16,
					24,
					32
				].includes(f.bits)) return null;
				if (f.align !== f.channels * f.bits / 8 || f.byteRate !== f.rate * f.align) return null;
				const dataBytes = size === 0 || size === 0xffffffff || body + size > b.length ? b.length - body : size;
				if (dataBytes <= 0) return null;
				return {
					type: "audio/wav",
					ext: "wav",
					durationMs: Math.round(dataBytes * 1e3 / f.byteRate),
					exact: true
				};
			}
			at = body + size + (size & 1);
		}
		return null;
	}
	/** The file's real audio type and length, or null when it is not an MP3, an audio-only M4A or a PCM WAV. */
	function sniffAudio(bytes) {
		return sniffM4a(bytes) ?? sniffWav(bytes) ?? sniffMp3(bytes);
	}
	// scripts/mock-boot.mjs
	globalThis.Buffer ??= { from: (s) => ({ toString: () => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }) };
	const q = new URLSearchParams(location.search);
	if (q.get("signedout") === "1") localStorage.removeItem(STORAGE_KEY);
	else localStorage.setItem(STORAGE_KEY, JSON.stringify(fakeSession()));
	if (q.get("nofile") === "1") {
		const i = tables.radio_tracks.findIndex((r) => r.song_id === uuid(701));
		if (i >= 0) tables.radio_tracks.splice(i, 1);
	}
	const realFetch = window.fetch.bind(window);
	window.fetch = async (input, init = {}) => {
		const req = input instanceof Request ? input : null;
		const url = req ? req.url : String(input);
		const method = (init.method ?? req?.method ?? "GET").toUpperCase();
		if (url.startsWith("https://lskrhgtxospgnjucjtdp.supabase.co")) {
			const headers = new Headers(init.headers ?? req?.headers ?? {});
			let body = init.body ?? null;
			if (body == null && req && method !== "GET" && method !== "HEAD") body = await req.clone().text();
			const res = mockRest(method, url, headers.get("accept") ?? "", fakeSession().user, typeof body === "string" ? body : null);
			return new Response(res.body, {
				status: res.status,
				headers: res.headers
			});
		}
		if (new URL(url, location.href).pathname === "/radio/status") return new Response(JSON.stringify({
			on: true,
			uploads: true
		}), {
			status: 200,
			headers: { "content-type": "application/json" }
		});
		return realFetch(input, init);
	};
	const RealXHR = window.XMLHttpRequest;
	var FakeXHR = class {
		constructor() {
			this.upload = {};
			this.status = 0;
			this.responseText = "";
			this._real = null;
		}
		open(method, url) {
			this._url = url;
			if (!String(url).includes("/radio/song-file")) {
				this._real = new RealXHR();
				this._real.open(method, url);
			}
		}
		setRequestHeader(k, v) {
			this._real?.setRequestHeader(k, v);
		}
		async send(body) {
			if (this._real) {
				const r = this._real;
				r.upload.onprogress = this.upload.onprogress;
				r.onload = () => {
					this.status = r.status;
					this.responseText = r.responseText;
					this.onload?.();
				};
				r.onerror = () => this.onerror?.();
				return r.send(body);
			}
			const params = new URL(this._url, location.href).searchParams;
			const bytes = new Uint8Array(await body.arrayBuffer());
			const split = Number(params.get("split") ?? bytes.length);
			const car = bytes.subarray(split);
			window.__lastUpload = {
				params: Object.fromEntries(params),
				originalBytes: split,
				carBytes: car.length,
				car
			};
			const info = car.length ? sniffAudio(car) : null;
			const kbps = info ? Math.round(car.length * 8 / info.durationMs) : 0;
			const note = document.createElement("pre");
			note.id = "mock-upload-check";
			note.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;background:#fff;color:#000;padding:6px;font:12px monospace;white-space:pre-wrap;max-width:90vw";
			note.textContent = `MOCK UPLOAD CHECK (demo only)\noriginal: ${split} bytes, duration_ms param ${params.get("duration_ms")}\ncar copy: ${car.length ? `${car.length} bytes, ${info?.type}, ${info ? Math.round(info.durationMs) : "?"} ms, about ${kbps} kbps` : "none (original reused)"}\nflags: rights=${params.get("rights")} explicit=${params.get("explicit")} radio=${params.get("radio")}`;
			document.body.appendChild(note);
			for (let i = 1; i <= 5; i++) {
				await new Promise((r) => setTimeout(r, 120));
				this.upload.onprogress?.({
					lengthComputable: true,
					loaded: bytes.length * i / 5,
					total: bytes.length
				});
			}
			this.status = 201;
			this.responseText = JSON.stringify({
				duration_ms: Number(params.get("duration_ms") ?? 0),
				car_copy: car.length > 0
			});
			this.onload?.();
		}
	};
	window.XMLHttpRequest = FakeXHR;
})();
