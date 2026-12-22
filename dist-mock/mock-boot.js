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
				goal_backers: 5,
				deadline: null,
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(102),
				goal_backers: null,
				deadline: ahead(10),
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(103),
				goal_backers: 20,
				deadline: null,
				closed_at: null,
				status: "open"
			},
			{
				request_id: uuid(104),
				goal_backers: 2,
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
				will_stream: true,
				will_share: true,
				memory: "Demo memory: she sang in the car every summer."
			},
			{
				n: 2102,
				request_id: uuid(101),
				user: P3,
				will_stream: true,
				will_share: false,
				memory: "Demo memory: her dog Biscuit howls at the radio."
			},
			{
				n: 2103,
				request_id: uuid(101),
				user: ME,
				will_stream: false,
				will_share: true,
				memory: null
			},
			{
				n: 2104,
				request_id: uuid(102),
				user: P2,
				will_stream: true,
				will_share: false,
				memory: "Demo memory: they met at a karaoke night."
			},
			{
				n: 2105,
				request_id: uuid(103),
				user: ME,
				will_stream: true,
				will_share: true,
				memory: "Demo memory: the launch party ran out of chairs."
			},
			{
				n: 2106,
				request_id: uuid(104),
				user: P3,
				will_stream: true,
				will_share: false,
				memory: "Demo memory: lo-fi on rainy Sundays."
			},
			{
				n: 2107,
				request_id: uuid(104),
				user: ME,
				will_stream: true,
				will_share: true,
				memory: null
			}
		].map((p, i) => ({
			id: uuid(p.n),
			request_id: p.request_id,
			user_id: p.user.id,
			tokens: null,
			will_stream: p.will_stream,
			will_share: p.will_share,
			memory: p.memory,
			created_at: iso(60 * (10 - i)),
			updated_at: iso(60 * (10 - i)),
			user: mini(byId(p.user.id))
		}));
		const of = (id) => pledges.filter((p) => p.request_id === id);
		const requestPots = pots.map((p) => ({
			request_id: p.request_id,
			goal_backers: p.goal_backers,
			goal_tokens: null,
			deadline: p.deadline,
			closed_at: p.closed_at,
			created_at: iso(1440)
		}));
		const potProgress = requestPots.map((p) => {
			const status = pots.find((x) => x.request_id === p.request_id).status;
			const backers = of(p.request_id);
			return {
				request_id: p.request_id,
				goal_backers: p.goal_backers,
				deadline: p.deadline,
				backer_count: backers.length,
				stream_count: backers.filter((b) => b.will_stream).length,
				share_count: backers.filter((b) => b.will_share).length,
				percent_of_goal: p.goal_backers ? Math.round(1e3 * backers.length / p.goal_backers) / 10 : null,
				is_open: p.closed_at === null && (p.deadline === null || new Date(p.deadline).getTime() > Date.now()) && ["open", "in_progress"].includes(status),
				closed_at: p.closed_at,
				created_at: p.created_at
			};
		});
		const reputationPoints = [{
			user_id: P2.id,
			request_id: uuid(104),
			points: 10 + 2 * of(uuid(104)).length,
			reason: "filled_request",
			created_at: iso(12)
		}];
		const profilePoints = [{
			user_id: P2.id,
			points: reputationPoints.reduce((n, r) => n + r.points, 0),
			requests_filled: reputationPoints.length
		}];
		const tables = {
			seals,
			seal_reactions: sealReactions,
			request_pots: requestPots,
			request_pot_progress: potProgress,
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
			}),
			reputation_points: reputationPoints,
			profile_points: profilePoints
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
					"People can back this request by promising to stream or share it."
				],
				[
					"request-chip-in-requester",
					`/requests/${uuid(101)}`,
					"3 of 5 backers"
				],
				[
					"request-chip-in-memories",
					`/requests/${uuid(101)}`,
					"Demo memory: her dog Biscuit howls at the radio."
				],
				[
					"request-chip-in-pledge",
					`/requests/${uuid(102)}`,
					"Backing a request shows the artist people want this song."
				],
				[
					"request-chip-in-mine",
					`/requests/${uuid(103)}`,
					"You back this request"
				],
				[
					"request-made-with",
					`/requests/${uuid(104)}`,
					"Made with"
				],
				[
					"request-points",
					`/requests/${uuid(104)}`,
					"earned 14 points for filling this request"
				],
				[
					"profile-points",
					`/u/${P2.handle}`,
					"14 points · 1 request filled"
				],
				[
					"song-made-with",
					`/songs/${uuid(705)}`,
					"Everyone who backed this request"
				],
				[
					"notifications-gifts-seal",
					"/notifications",
					"you sealed a song for sent a reaction to"
				],
				[
					"notifications-gifts-pledge",
					"/notifications",
					"backed your request"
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
	// scripts/mock-collab.mjs
	function mock_collab({ uuid, iso, mini, byId, songs, profiles, collabs, ME, P2, P3 }) {
		const extras = {
			[ME.id]: {
				roles: ["producer", "lyricist"],
				instruments: ["Piano"],
				influences: ["Demo influence: Sade"],
				available_now: true,
				daw: "Demo DAW",
				ai_tools: ["suno"],
				maker_label: "hybrid",
				voice_type: null,
				voice_range: null,
				last_active_at: iso(5)
			},
			[P2.id]: {
				roles: ["vocalist", "human_singer_for_ai_track"],
				instruments: ["Guitar", "Bass"],
				influences: ["Demo influence: Erykah Badu", "Demo influence: D'Angelo"],
				available_now: true,
				daw: "Demo DAW",
				ai_tools: ["suno", "eleven_music"],
				maker_label: "human",
				voice_type: "Alto",
				voice_range: "E3 to A5",
				last_active_at: iso(180),
				location: "Demo City"
			},
			[P3.id]: {
				roles: ["mixer"],
				instruments: [],
				influences: [],
				available_now: false,
				daw: null,
				ai_tools: ["treblo"],
				maker_label: "ai",
				voice_type: null,
				voice_range: null,
				last_active_at: iso(5760)
			}
		};
		for (const p of profiles) Object.assign(p, {
			roles: [],
			instruments: [],
			influences: [],
			available_now: false,
			daw: null,
			ai_tools: [],
			maker_label: null,
			voice_type: null,
			voice_range: null,
			last_active_at: null
		}, extras[p.id] ?? {});
		for (const c of collabs) Object.assign(c, {
			roles_wanted: [],
			remote_ok: true,
			city: null,
			scope: null,
			credit: null,
			tools: [],
			song_id: null,
			created_at: c.created_at ?? iso(360)
		});
		collabs.push({
			id: uuid(403),
			author_id: ME.id,
			title: "Demo collab: alto vocal for a bayou soul ballad",
			description: "Demo description. The demo is done, it needs a warm human vocal on the chorus.",
			looking_for: [],
			genres: ["Soul", "Lo-fi"],
			suno_url: null,
			status: "open",
			roles_wanted: ["vocalist", "human_singer_for_ai_track"],
			remote_ok: true,
			city: null,
			scope: "one_song",
			credit: "credit_only",
			tools: ["suno"],
			song_id: uuid(701),
			created_at: iso(30)
		}, {
			id: uuid(404),
			author_id: P2.id,
			title: "Demo collab: starting a live band in Demo City",
			description: "Demo description. Looking for a drummer and a mixer for an ongoing band.",
			looking_for: [],
			genres: ["Rock"],
			suno_url: null,
			status: "open",
			roles_wanted: [
				"player",
				"mixer",
				"band_member"
			],
			remote_ok: false,
			city: "Demo City",
			scope: "ongoing_band",
			credit: "skill_swap",
			tools: [],
			song_id: null,
			created_at: iso(90)
		});
		const song = (id) => {
			const s = songs.find((x) => x.id === id);
			return s ? {
				id: s.id,
				title: s.title
			} : null;
		};
		const rooms = [{
			id: uuid(4101),
			owner_id: ME.id,
			title: "Demo room: Porch Light needs a real vocal",
			brief: "Demo brief. The song is in D minor at 72 BPM. I need a warm lead on the chorus and a harmony if you hear one.",
			song_id: uuid(701),
			collab_post_id: uuid(403),
			forked_from: null,
			allow_forks: true,
			status: "open",
			created_at: iso(1200),
			updated_at: iso(20)
		}, {
			id: uuid(4102),
			owner_id: P2.id,
			title: "Demo room: Night Bus Home remix kit",
			brief: "Demo brief. Add a bass line or a new drum part. Forks welcome.",
			song_id: uuid(702),
			collab_post_id: null,
			forked_from: null,
			allow_forks: true,
			status: "open",
			created_at: iso(1800),
			updated_at: iso(120)
		}].map((r) => ({
			...r,
			owner: mini(byId(r.owner_id)),
			song: song(r.song_id)
		}));
		const takes = [
			{
				id: uuid(4201),
				room_id: uuid(4101),
				author_id: P2.id,
				role: "vocalist",
				note: "Demo note: a lead vocal on both choruses, dry.",
				link_url: null,
				r2_key: `collab/${"a".repeat(32)}.mp3`,
				content_type: "audio/mpeg",
				byte_size: 96e4,
				duration_ms: 61e3,
				status: "accepted",
				decided_at: iso(25),
				created_at: iso(300)
			},
			{
				id: uuid(4202),
				room_id: uuid(4101),
				author_id: P3.id,
				role: "mixer",
				note: "Demo note: a rough mix with the vocal up front.",
				link_url: "https://example.com/demo-mix",
				r2_key: null,
				content_type: null,
				byte_size: null,
				duration_ms: null,
				status: "pending",
				decided_at: null,
				created_at: iso(40)
			},
			{
				id: uuid(4203),
				room_id: uuid(4102),
				author_id: ME.id,
				role: "producer",
				note: "Demo note: a new bass line.",
				link_url: "https://example.com/demo-bass",
				r2_key: null,
				content_type: null,
				byte_size: null,
				duration_ms: null,
				status: "pending",
				decided_at: null,
				created_at: iso(60)
			}
		].map((t) => ({
			...t,
			author: mini(byId(t.author_id))
		}));
		const credits = [{
			id: uuid(4301),
			song_id: uuid(701),
			person_id: P2.id,
			role: "vocalist",
			from_room: uuid(4101),
			from_take: uuid(4201),
			created_at: iso(25)
		}].map((c) => ({
			...c,
			person: mini(byId(c.person_id)),
			song: song(c.song_id)
		}));
		const saved = [{
			id: uuid(4401),
			owner_id: ME.id,
			name: "Demo search: Vocalist, Soul",
			filters: {
				role: "vocalist",
				genre: "Soul"
			},
			alerts: true,
			created_at: iso(1440)
		}, {
			id: uuid(4402),
			owner_id: ME.id,
			name: "Demo search: Available now",
			filters: { available: true },
			alerts: false,
			created_at: iso(2880)
		}];
		const blank = {
			song_id: null,
			post_id: null,
			topic_id: null,
			request_id: null,
			collab_id: null,
			room_id: null
		};
		const notifications = [
			{
				id: uuid(4501),
				user_id: ME.id,
				actor_id: P2.id,
				kind: "collab_match",
				...blank,
				collab_id: uuid(404),
				read_at: null,
				created_at: iso(88)
			},
			{
				id: uuid(4502),
				user_id: ME.id,
				actor_id: P3.id,
				kind: "take_added",
				...blank,
				room_id: uuid(4101),
				read_at: null,
				created_at: iso(40)
			},
			{
				id: uuid(4503),
				user_id: ME.id,
				actor_id: P2.id,
				kind: "take_accepted",
				...blank,
				room_id: uuid(4102),
				read_at: iso(60),
				created_at: iso(61)
			}
		].map((n) => ({
			...n,
			actor: mini(byId(n.actor_id))
		}));
		const artistRow = (p) => ({
			id: p.id,
			handle: p.handle,
			display_name: p.display_name,
			avatar_url: p.avatar_url,
			bio: p.bio,
			genres: p.genres,
			roles: p.roles ?? [],
			ai_tools: p.ai_tools ?? [],
			maker_label: p.maker_label ?? null,
			available_now: Boolean(p.available_now),
			location: p.location ?? null,
			last_active_at: p.last_active_at ?? null,
			song_count: songs.filter((s) => s.owner_id === p.id).length,
			has_audio: songs.some((s) => s.owner_id === p.id)
		});
		return {
			tables: {
				collab_rooms: rooms,
				collab_takes: takes,
				song_credits: credits,
				saved_searches: saved,
				blocks: [],
				collab_broadcasts: []
			},
			rpcs: {
				artist_search: (a = {}) => profiles.filter((p) => (!a.p_role || (p.roles ?? []).includes(a.p_role)) && (!a.p_available || p.available_now)).map(artistRow).sort((x, y) => String(y.last_active_at ?? "").localeCompare(String(x.last_active_at ?? ""))),
				collab_broadcast_preview: () => ({
					matches: 1,
					already_sent: false,
					left_today: 3,
					needs_roles: false,
					open: true
				}),
				touch_last_active: () => null
			},
			notifications,
			mockRoutes: [
				[
					"collabs-looking-for",
					"/collabs",
					"Demo collab: alto vocal for a bayou soul ballad"
				],
				[
					"collabs-role-filter",
					"/collabs?role=mixer",
					"Demo collab: starting a live band in Demo City"
				],
				[
					"collab-looking-for-author",
					`/collabs/${uuid(403)}`,
					"Ask all matches"
				],
				[
					"collab-looking-for-other",
					`/collabs/${uuid(404)}`,
					"Skill swap"
				],
				[
					"collab-edit",
					`/collabs/${uuid(403)}/edit`,
					"Edit your collab"
				],
				[
					"find",
					"/find",
					"Demo Creator"
				],
				[
					"find-saved",
					"/find",
					"Demo search: Vocalist, Soul"
				],
				[
					"find-filtered",
					"/find?role=vocalist&available=1",
					"Available now"
				],
				[
					"rooms",
					"/rooms",
					"Demo room: Porch Light needs a real vocal"
				],
				[
					"rooms-new",
					"/rooms/new",
					"Open a room"
				],
				[
					"room-detail",
					`/rooms/${uuid(4101)}`,
					"Waiting for you"
				],
				[
					"room-detail-credits",
					`/rooms/${uuid(4101)}`,
					"Demo note: a lead vocal on both choruses"
				],
				[
					"room-detail-other",
					`/rooms/${uuid(4102)}`,
					"Fork this room"
				],
				[
					"room-missing",
					`/rooms/11111111-2222-4333-8444-555555555555`,
					"Room not found"
				],
				[
					"settings-collab",
					"/settings",
					"Collaborating"
				],
				[
					"profile-collab-strip",
					`/u/${P2.handle}`,
					"E3 to A5"
				],
				[
					"profile-credits",
					`/u/${P2.handle}?tab=credits`,
					"Demo song: Porch Light"
				],
				[
					"song-credits",
					`/songs/${uuid(701)}`,
					"From a room"
				],
				[
					"notifications-collab",
					"/notifications",
					"matches your saved search"
				],
				[
					"notifications-take",
					"/notifications",
					"added a take to your room"
				]
			],
			liveRoutes: [
				["find", "/find"],
				["rooms", "/rooms"],
				["rooms-new", "/rooms/new"],
				["room-detail", `/rooms/11111111-2222-4333-8444-555555555555`],
				["collab-edit", `/collabs/11111111-2222-4333-8444-555555555555/edit`]
			]
		};
	}
	// scripts/mock-growth.mjs
	function mock_growth({ uuid, iso, mini, byId, songs, videos, ME, P2, P3, P4 }) {
		const song = (id) => {
			const s = songs.find((x) => x.id === id);
			return s ? {
				...s,
				owner: mini(byId(s.owner_id))
			} : null;
		};
		const ahead = (mins) => iso(-mins);
		const C_OPEN = uuid(3101);
		const C_CLOSED = uuid(3102);
		const C_DRAFT = uuid(3103);
		const challengeRows = [
			{
				id: C_OPEN,
				title: "Demo challenge: a first dance song",
				brief: "Demo brief. A slow, warm song for a first dance at a small wedding. Soul or indie, under four minutes, with a chorus people can sway to.",
				from_request_id: uuid(102),
				starts_at: iso(2880),
				ends_at: ahead(7200),
				status: "open",
				created_by: P2.id,
				created_at: iso(4320),
				closed_at: null,
				request: {
					id: uuid(102),
					title: "Demo request: first dance song",
					requester_id: P3.id
				}
			},
			{
				id: C_CLOSED,
				title: "Demo challenge: a road trip singalong",
				brief: "Demo brief for a finished challenge: windows down, a chorus for the whole car.",
				from_request_id: null,
				starts_at: iso(17280),
				ends_at: iso(7200),
				status: "closed",
				created_by: P2.id,
				created_at: iso(18720),
				closed_at: iso(4320),
				request: null
			},
			{
				id: C_DRAFT,
				title: "Demo challenge: draft for next week",
				brief: "Demo brief for a draft only admins see.",
				from_request_id: null,
				starts_at: ahead(8640),
				ends_at: ahead(18720),
				status: "draft",
				created_by: ME.id,
				created_at: iso(30),
				closed_at: null,
				request: null
			}
		];
		const entry = (n, challenge, person, songId, extra = {}) => ({
			id: uuid(3200 + n),
			challenge_id: challenge,
			entrant_id: person.id,
			song_id: songId,
			note: null,
			created_at: iso(60 * (10 + n)),
			shortlisted_at: null,
			winner_rank: null,
			entrant: mini(person),
			song: song(songId),
			...extra
		});
		const entryRows = [
			entry(1, C_OPEN, P2, uuid(703), {
				note: "Demo entry note: I slowed the chorus down so it is easy to sway to.",
				shortlisted_at: iso(60)
			}),
			entry(2, C_OPEN, P4, uuid(705), { note: null }),
			entry(3, C_CLOSED, ME, uuid(701), {
				winner_rank: 1,
				shortlisted_at: iso(5760),
				note: "Demo entry note: written for the drive home."
			}),
			entry(4, C_CLOSED, P2, uuid(702), {
				winner_rank: 2,
				shortlisted_at: iso(5760)
			}),
			entry(5, C_CLOSED, P3, uuid(704), {})
		];
		const curatorRows = [{
			user_id: ME.id,
			note: "Demo note: slow soul and anything with a real bridge.",
			genres: ["Soul", "Lo-fi"],
			created_at: iso(8640),
			profile: mini(ME)
		}, {
			user_id: P2.id,
			note: "Demo note: house and late night electronic.",
			genres: ["House"],
			created_at: iso(12960),
			profile: mini(P2)
		}];
		const queueRows = [{
			id: uuid(3301),
			song_id: uuid(701),
			sender_id: ME.id,
			note: "Demo send note: my favorite of the year.",
			created_at: iso(1800),
			withdrawn_at: null
		}, {
			id: uuid(3302),
			song_id: uuid(702),
			sender_id: P2.id,
			note: "Demo send note: best on headphones.",
			created_at: iso(300),
			withdrawn_at: null
		}];
		const pickRows = [{
			queue_id: uuid(3301),
			curator_id: P2.id,
			song_id: uuid(701),
			verdict: "pick",
			note: "Demo pick note: that last chorus.",
			created_at: iso(1200),
			curator: mini(P2)
		}];
		const badgeRows = [
			{
				profile_id: ME.id,
				kind: "challenge_winner",
				label: "Challenge winner",
				challenge_id: C_CLOSED,
				challenge_title: challengeRows[1].title,
				rank: 1,
				song_id: uuid(701),
				awarded_at: iso(4320)
			},
			{
				profile_id: P2.id,
				kind: "challenge_winner",
				label: "2nd place",
				challenge_id: C_CLOSED,
				challenge_title: challengeRows[1].title,
				rank: 2,
				song_id: uuid(702),
				awarded_at: iso(4320)
			},
			...curatorRows.map((c) => ({
				profile_id: c.user_id,
				kind: "curator",
				label: "Curator",
				challenge_id: null,
				challenge_title: null,
				rank: null,
				song_id: null,
				awarded_at: c.created_at
			}))
		];
		const homeRows = entryRows.filter((e) => e.challenge_id === C_CLOSED && e.winner_rank).map((e) => ({
			kind: "challenge_winner",
			challenge_id: C_CLOSED,
			challenge_title: challengeRows[1].title,
			rank: e.winner_rank,
			song_id: e.song_id,
			profile_id: e.entrant_id,
			featured_at: iso(4320)
		}));
		const yt = videos.find((v) => v.id === uuid(1201));
		if (yt) Object.assign(yt, {
			provider: "youtube",
			external_id: null,
			song_id: null,
			made_with: "none",
			ai_level: "no_ai"
		});
		if (!videos.some((v) => v.id === uuid(1202))) videos.push({
			id: uuid(1202),
			owner_id: ME.id,
			title: "Demo video: TikTok cut of Porch Light",
			provider: "tiktok",
			youtube_id: null,
			external_id: "6718335390845095173",
			song_id: uuid(701),
			made_with: "flow",
			ai_level: "ai_generated",
			created_at: iso(480)
		}, {
			id: uuid(1203),
			owner_id: P2.id,
			title: "Demo video: Vimeo visualizer for Night Bus Home",
			provider: "vimeo",
			youtube_id: null,
			external_id: "76979871",
			song_id: uuid(702),
			made_with: "runway",
			ai_level: "ai_core",
			created_at: iso(720)
		});
		const rpcs = {
			radio_is_admin: () => true,
			challenge_can_judge: () => true,
			challenge_enter: (args) => ({
				...entry(9, args.p_challenge, ME, args.p_song),
				note: args.p_note ?? null
			}),
			challenge_withdraw: () => null,
			challenge_shortlist: (args) => entryRows.find((e) => e.id === args.p_entry) ?? null,
			challenge_pick_winners: (args) => challengeRows.find((c) => c.id === args.p_challenge) ?? null,
			challenge_set_status: (args) => challengeRows.find((c) => c.id === args.p_challenge) ?? null,
			challenge_save: () => challengeRows[2],
			challenge_from_top_request: () => challengeRows[2],
			song_radio_ready: (args) => args.p_song !== uuid(704),
			curator_sends_left: () => 2,
			curator_send: (args) => ({
				id: uuid(3309),
				song_id: args.p_song,
				sender_id: ME.id,
				note: args.p_note ?? null,
				created_at: iso(0),
				withdrawn_at: null
			}),
			curator_withdraw: () => null,
			curator_verdict: (args) => ({
				queue_id: args.p_item,
				curator_id: ME.id,
				song_id: uuid(702),
				verdict: args.p_verdict,
				note: args.p_note ?? null,
				created_at: iso(0)
			}),
			curator_queue_next: () => queueRows.filter((q) => q.sender_id !== ME.id && !q.withdrawn_at && !pickRows.some((p) => p.queue_id === q.id && p.curator_id === ME.id)).map((q) => ({
				...q,
				pick_count: pickRows.filter((p) => p.queue_id === q.id && p.verdict === "pick").length
			}))
		};
		const tables = {
			challenges: challengeRows,
			challenge_entries: entryRows,
			curators: curatorRows,
			curator_queue: queueRows.map((q) => {
				const s = songs.find((x) => x.id === q.song_id);
				return {
					...q,
					song: s ? {
						id: s.id,
						title: s.title,
						cover_url: null
					} : null,
					picks: pickRows.filter((p) => p.queue_id === q.id)
				};
			}),
			curator_picks: pickRows,
			profile_badges: badgeRows,
			home_features: homeRows
		};
		const radioChannel = {
			id: "picks",
			name: "Curator Picks",
			tagline: "Demo tagline: songs ONUS curators picked, and challenge winners.",
			genres: [],
			live: false,
			sort: 40,
			track_count: 0,
			blocks: [],
			block_now: null,
			block_next: null
		};
		const missing = "11111111-2222-4333-8444-555555555555";
		return {
			tables,
			rpcs,
			radioChannel,
			mockRoutes: [
				[
					"challenges",
					"/challenges",
					"Demo challenge: a first dance song"
				],
				[
					"challenges-prize",
					"/challenges",
					"No money or credits change hands"
				],
				[
					"challenges-admin",
					"/challenges",
					"Draft from top request"
				],
				[
					"challenges-admin-draft",
					"/challenges",
					"Demo challenge: draft for next week"
				],
				[
					"challenge-open",
					`/challenges/${C_OPEN}`,
					"Enter this challenge"
				],
				[
					"challenge-open-entries",
					`/challenges/${C_OPEN}`,
					"Demo entry note: I slowed the chorus down"
				],
				[
					"challenge-open-judge",
					`/challenges/${C_OPEN}`,
					"On shortlist"
				],
				[
					"challenge-open-central",
					`/challenges/${C_OPEN}`,
					"Central"
				],
				[
					"challenge-closed",
					`/challenges/${C_CLOSED}`,
					"2nd place"
				],
				[
					"challenge-closed-mine",
					`/challenges/${C_CLOSED}`,
					"You entered"
				],
				[
					"challenge-missing",
					`/challenges/${missing}`,
					"Challenge not found"
				],
				[
					"curators",
					"/curators",
					"Demo song: Night Bus Home"
				],
				[
					"curators-queue-note",
					"/curators",
					"Demo send note: best on headphones."
				],
				[
					"curators-sends",
					"/curators",
					"2 of 3 sends left this week"
				],
				[
					"curators-sends-pick",
					"/curators",
					"Demo pick note: that last chorus."
				],
				[
					"song-curators-owner",
					`/songs/${uuid(701)}`,
					"With the curators"
				],
				[
					"song-picked-by",
					`/songs/${uuid(701)}`,
					"Picked by"
				],
				[
					"song-tiktok-video",
					`/songs/${uuid(701)}`,
					"Demo video: TikTok cut of Porch Light"
				],
				[
					"song-video-credits",
					`/songs/${uuid(701)}`,
					"Made with Flow (Google)"
				],
				[
					"song-vimeo-video",
					`/songs/${uuid(702)}`,
					"Demo video: Vimeo visualizer for Night Bus Home"
				],
				[
					"profile-badges",
					`/u/${ME.handle}`,
					"Challenge winner"
				],
				[
					"profile-badges-curator",
					`/u/${P2.handle}`,
					"Curator"
				],
				[
					"profile-videos-providers",
					`/u/${ME.handle}?tab=videos`,
					"Demo video: TikTok cut of Porch Light"
				],
				[
					"home-winners",
					"/",
					"Challenge winners"
				],
				[
					"requests-challenge",
					"/requests",
					"This week's challenge"
				],
				[
					"request-challenge-banner",
					`/requests/${uuid(102)}`,
					"This request is a weekly challenge"
				],
				[
					"radio-picks-empty",
					"/radio?ch=picks",
					"First picks coming soon"
				],
				[
					"radio-picks-card",
					"/radio",
					"Curator Picks"
				]
			],
			liveRoutes: [
				["challenges", "/challenges"],
				["challenge", `/challenges/${missing}`],
				["curators", "/curators"]
			]
		};
	}
	// scripts/mock-guess.mjs
	function mock_guess({ uuid, ME, P2, P3 }) {
		const song = (id, title, owner, level, tool = "suno", model = null) => ({
			id: uuid(id),
			title,
			made_with: tool,
			model_version: model,
			ai_level: level,
			handle: owner.handle,
			display_name: owner.display_name
		});
		const truthOf = {
			ai_generated: "ai",
			ai_core: "mixed",
			ai_production: "mixed",
			no_ai: "human"
		};
		const songs = {
			[uuid(4201)]: song(702, "Demo song: Night Bus Home", P2, "ai_generated", "suno", "v5.5"),
			[uuid(4202)]: song(703, "Demo song: Paper Boats", P2, "no_ai", "other"),
			[uuid(4203)]: song(704, "Demo song with a deliberately long title to test how rows truncate on phones", P3, "ai_core", "suno", "v5"),
			[uuid(4204)]: song(705, "Demo song: backed birthday song", P2, "ai_production", "other"),
			[uuid(4205)]: song(708, "Demo song: Eleven Orchard", P3, "ai_generated", "eleven_music")
		};
		const items = [
			{
				id: uuid(4201),
				mode: "daily",
				slot: 1,
				clip_ms: 3e4,
				guess: "ai",
				confidence: 3,
				truth: "ai",
				points: 100,
				song: songs[uuid(4201)]
			},
			{
				id: uuid(4202),
				mode: "daily",
				slot: 2,
				clip_ms: 2e4,
				guess: "ai",
				confidence: 2,
				truth: "human",
				points: -25,
				song: songs[uuid(4202)]
			},
			{
				id: uuid(4203),
				mode: "daily",
				slot: 3,
				clip_ms: 3e4,
				guess: null,
				confidence: null,
				truth: null,
				points: null,
				song: null
			},
			{
				id: uuid(4204),
				mode: "daily",
				slot: 4,
				clip_ms: 25e3,
				guess: null,
				confidence: null,
				truth: null,
				points: null,
				song: null
			},
			{
				id: uuid(4205),
				mode: "daily",
				slot: 5,
				clip_ms: 3e4,
				guess: null,
				confidence: null,
				truth: null,
				points: null,
				song: null
			}
		];
		const points = (g, t, c) => g === t ? [
			50,
			75,
			100
		][c - 1] : g === "mixed" || t === "mixed" ? [
			20,
			10,
			0
		][c - 1] : [
			0,
			-25,
			-50
		][c - 1];
		return {
			rpcs: {
				game_daily: () => ({
					day: "2026-12-22",
					items,
					pool: 42
				}),
				game_next: () => ({ item: {
					id: uuid(4299),
					mode: "endless",
					slot: 1,
					clip_ms: 3e4,
					guess: null,
					confidence: null,
					truth: null,
					points: null,
					song: null
				} }),
				game_guess: (args) => {
					const it = items.find((i) => i.id === args.p_item);
					if (!it) return null;
					if (!it.guess) {
						const s = songs[it.id];
						it.guess = args.p_guess;
						it.confidence = args.p_confidence;
						it.truth = truthOf[s.ai_level];
						it.points = points(it.guess, it.truth, it.confidence);
						it.song = s;
					}
					return {
						...it,
						song_guesses: 12,
						song_fooled: 7
					};
				},
				game_me: () => ({
					streak: 4,
					best_streak: 9,
					played: 61,
					right: 38,
					points: 3240,
					by_confidence: [
						{
							confidence: 1,
							n: 14,
							right: 6
						},
						{
							confidence: 2,
							n: 30,
							right: 19
						},
						{
							confidence: 3,
							n: 17,
							right: 13
						}
					]
				}),
				game_leaderboard: () => [
					{
						handle: P3.handle,
						display_name: P3.display_name,
						points: 1840,
						played: 25
					},
					{
						handle: ME.handle,
						display_name: ME.display_name,
						points: 1215,
						played: 20
					},
					{
						handle: P2.handle,
						display_name: P2.display_name,
						points: 640,
						played: 10
					}
				],
				game_song_stats: (args) => args.p_song === uuid(702) ? {
					guesses: 23,
					fooled: 9,
					said_ai: 14,
					said_mixed: 6,
					said_human: 3
				} : {
					guesses: 2,
					fooled: 1,
					said_ai: 1,
					said_mixed: 0,
					said_human: 1
				},
				song_game_status: (args) => args.p_song === uuid(701) ? {
					in_game: true,
					has_label: true,
					has_file: true,
					opt_out: false,
					hook_start_ms: 62e3,
					hook_len_ms: 3e4,
					duration_ms: 184e3
				} : {
					in_game: false,
					has_label: false,
					has_file: true,
					opt_out: false,
					hook_start_ms: null,
					hook_len_ms: null,
					duration_ms: 151e3
				},
				song_game_set: (args) => ({
					in_game: !args.p_opt_out,
					hook_start_ms: args.p_hook_start_ms,
					hook_len_ms: args.p_hook_len_ms,
					game_opt_out: args.p_opt_out
				}),
				admin_game_overview: () => ({
					pool: 42,
					labelled_with_file_missing_label: 88,
					players_7d: 17,
					guesses_7d: 402,
					flags: [{
						song_id: uuid(703),
						title: "Demo song: Paper Boats",
						handle: P2.handle,
						ai_level: "no_ai",
						guesses: 19,
						confident_wrong: 9,
						said_ai: 14,
						said_mixed: 3,
						said_human: 2,
						doubt: .74
					}]
				})
			},
			routes: [
				[
					"guess",
					"/guess",
					"How was it made?"
				],
				[
					"guess-progress",
					"/guess",
					"Clip 3 of 5"
				],
				[
					"song-new-human",
					"/songs/new?tool=human",
					"Human-made songs follow the same rules"
				],
				[
					"explore-new-human",
					"/explore?tab=new&made=human",
					"Demo song: Porch Session Take Two"
				],
				[
					"song-detail-human-link",
					`/songs/${uuid(709)}`,
					"The player loads from SoundCloud"
				],
				[
					"song-detail-human-tag",
					`/songs/${uuid(709)}`,
					"Made by people"
				],
				[
					"song-detail-guess-hook",
					`/songs/${uuid(701)}`,
					"Your clip in"
				],
				[
					"song-detail-fool-rate",
					`/songs/${uuid(702)}`,
					"Fooled 39% of 23 listeners"
				],
				[
					"admin-game",
					"/admin/game",
					"Players disagree with the artist"
				],
				[
					"play-guess",
					"/play",
					"ONUS Guess"
				]
			],
			liveRoutes: [["guess", "/guess"]]
		};
	}
	// scripts/mock-track.mjs
	function mock_track() {
		const feature_flags = [
			{
				key: "hosts",
				enabled: true,
				label: "AI radio hosts",
				description: "Demo: off skips host breaks on the radio."
			},
			{
				key: "discord_link",
				enabled: true,
				label: "Discord link",
				description: "Demo: off hides Discord mentions."
			},
			{
				key: "signups",
				enabled: true,
				label: "New sign-ups",
				description: "Demo: off hides the sign-up form."
			},
			{
				key: "song_files",
				enabled: true,
				label: "Song file uploads",
				description: "Demo: off pauses Add song files."
			}
		];
		const track_events = (args = {}) => Array.isArray(args.p_events) ? Math.min(args.p_events.length, 25) : 0;
		const log_client_error = () => null;
		return {
			tables: { feature_flags },
			rpcs: {
				track_events,
				log_client_error
			},
			mockRoutes: [
				[
					"privacy-counts",
					"/privacy",
					"What ONUS counts"
				],
				[
					"settings-usage-counts",
					"/settings",
					"Share anonymous usage counts"
				],
				[
					"auth-signup-open",
					"/auth?mode=signup",
					"Create your account"
				]
			],
			liveRoutes: []
		};
	}
	// scripts/mock-admin.mjs
	const NOW = Date.now();
	const MIN = 6e4;
	const DAY = 864e5;
	const iso$1 = (minsAgo) => (/* @__PURE__ */ new Date(NOW - minsAgo * MIN)).toISOString();
	const dayStr = (daysAgo) => (/* @__PURE__ */ new Date(NOW - daysAgo * DAY)).toISOString().slice(0, 10);
	const uuid$1 = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
	/** Smooth made-up numbers, the same on every run. */
	const wave = (i, base, amp, k = .7, trend = 0) => Math.max(0, Math.round(base + amp * Math.sin(i * k + 1) + amp * .4 * Math.cos(i * k * 2.3) + i * trend));
	const ADMIN_ALL_CAPS = [
		"overview",
		"moderate",
		"users",
		"ban",
		"songs",
		"audit",
		"errors",
		"health",
		"provenance",
		"analytics",
		"listeners",
		"radio",
		"flags",
		"roles",
		"emails"
	];
	const HANDLES = [
		"demo_you",
		"demo_creator",
		"demo_listener",
		"demo_newcomer",
		"demo_tidewater",
		"demo_static_bloom",
		"demo_porchlight",
		"demo_nightbus",
		"demo_mira",
		"demo_kestrel",
		"demo_lowtide",
		"demo_fieldnotes"
	];
	const TITLES = [
		"Porch Light",
		"Night Bus Home",
		"Paper Boats",
		"Kitchen Radio",
		"Seventh Floor",
		"Harbor Lights",
		"Slow Motor",
		"Paper Lanterns",
		"Moon Errand",
		"Tidewater",
		"Glass Orchard",
		"Dry Season",
		"Second Ferry",
		"Laundromat Hymn",
		"Orange Room",
		"Last Bus Out"
	];
	const TOOLS = [
		"suno",
		"suno",
		"suno",
		"treblo",
		"eleven_music",
		"flow_music",
		"udio",
		"suno"
	];
	const PLANS = [
		"pro",
		"premier",
		"free",
		"pro",
		null
	];
	const users = Array.from({ length: 84 }, (_, i) => {
		const handle = i < HANDLES.length ? HANDLES[i] : `demo_member_${i + 1}`;
		return {
			id: uuid$1(i + 1),
			handle,
			display_name: `Demo ${handle.replace(/^demo_/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
			avatar_url: null,
			created_at: iso$1(1440 * (i < 42 ? .15 + i * .33 : 14 + (i - 42) * 1.4)),
			last_active_at: i % 7 === 5 ? null : iso$1(30 + i * 97),
			songs: wave(i, 6, 5, 1.3),
			files: wave(i, 3, 3, .9),
			reports_against: i === 9 ? 3 : i === 22 ? 1 : 0,
			role: i === 0 ? "owner" : i === 1 ? "moderator" : i === 4 ? "curator" : null,
			banned_until: i === 22 ? iso$1(-8640) : null,
			email: `demo${i + 1}@example.com`
		};
	});
	const userById = (id) => users.find((u) => u.id === id);
	const songs$1 = Array.from({ length: 132 }, (_, i) => {
		const tool = TOOLS[i % TOOLS.length];
		const hasFile = tool !== "udio" && i % 3 !== 2;
		const owner = users[i % 30];
		return {
			id: uuid$1(9e3 + i),
			title: `Demo song: ${TITLES[i % TITLES.length]}${i >= TITLES.length ? ` ${Math.floor(i / TITLES.length) + 1}` : ""}`,
			handle: owner.handle,
			owner_id: owner.id,
			created_at: iso$1(60 * (3 + i * 9)),
			made_with: tool,
			made_plan: tool === "suno" ? PLANS[i % PLANS.length] : null,
			ai_level: [
				"ai_generated",
				"ai_core",
				"ai_production",
				null
			][i % 4],
			radio_ok: hasFile && i % 5 !== 0,
			provenance_status: hasFile ? i % 5 === 0 ? "unclear" : "verified" : null,
			has_file: hasFile,
			file_status: hasFile ? i % 11 === 4 ? "hidden" : "active" : null,
			plays_30d: wave(i, 40, 35, .37),
			likes: wave(i, 9, 8, .53),
			hidden_at: i === 13 ? iso$1(300) : null
		};
	});
	const modItems = [
		{
			kind: "song",
			target_id: uuid$1(9013),
			report_count: 3,
			reasons: ["Not their song", "Copied lyrics"],
			first_at: iso$1(1200),
			last_at: iso$1(12),
			preview: "Demo song: Orange Room",
			author_id: uuid$1(14),
			author_handle: users[13].handle,
			hidden: false,
			status: "open"
		},
		{
			kind: "comment",
			target_id: uuid$1(6101),
			report_count: 2,
			reasons: ["Rude or hateful"],
			first_at: iso$1(180),
			last_at: iso$1(48),
			preview: "Demo comment: this is the worst chorus I have heard all year and you should stop making music.",
			author_id: uuid$1(10),
			author_handle: users[9].handle,
			hidden: false,
			status: "open"
		},
		{
			kind: "chat",
			target_id: uuid$1(6102),
			report_count: 1,
			reasons: ["Spam"],
			first_at: iso$1(140),
			last_at: iso$1(140),
			preview: "Demo chat message: buy followers at demo dot example",
			author_id: uuid$1(23),
			author_handle: users[22].handle,
			hidden: false,
			status: "open"
		},
		{
			kind: "radio_track",
			target_id: uuid$1(6103),
			report_count: 2,
			reasons: ["Wrong song file", "Bad audio"],
			first_at: iso$1(1800),
			last_at: iso$1(120),
			preview: "Demo song: Glass Orchard (song file)",
			author_id: uuid$1(6),
			author_handle: users[5].handle,
			hidden: false,
			status: "open"
		},
		{
			kind: "profile",
			target_id: uuid$1(10),
			report_count: 1,
			reasons: ["Pretending to be someone"],
			first_at: iso$1(3e3),
			last_at: iso$1(3e3),
			preview: "Demo Kestrel",
			author_id: uuid$1(10),
			author_handle: users[9].handle,
			hidden: false,
			status: "open"
		},
		{
			kind: "post",
			target_id: uuid$1(6104),
			report_count: 1,
			reasons: ["Other"],
			first_at: iso$1(4800),
			last_at: iso$1(4740),
			preview: "Demo post: dropping a new one tonight, link in bio",
			author_id: uuid$1(8),
			author_handle: users[7].handle,
			hidden: false,
			status: "dismissed"
		},
		{
			kind: "song",
			target_id: uuid$1(9014),
			report_count: 4,
			reasons: ["Not their song"],
			first_at: iso$1(12e3),
			last_at: iso$1(9e3),
			preview: "Demo song: Last Bus Out",
			author_id: uuid$1(15),
			author_handle: users[14].handle,
			hidden: true,
			status: "actioned"
		}
	];
	const provenance = [
		{
			song_id: uuid$1(9e3),
			title: "Demo song: Porch Light",
			handle: "demo_you",
			made_with: "suno",
			made_plan: "free",
			model_version: "v4.5",
			ai_level: "ai_generated",
			radio_ok: false,
			provenance_status: "unclear",
			provenance_source: "c2pa",
			file_id: uuid$1(7e3),
			file_status: "active",
			rights_confirmed_at: iso$1(1800),
			stream_license_at: iso$1(1800),
			created_at: iso$1(2400),
			blockers: ["Made on Suno's free plan, which does not allow commercial use", "The file's Suno watermark could not be read"]
		},
		{
			song_id: uuid$1(9005),
			title: "Demo song: Harbor Lights",
			handle: "demo_static_bloom",
			made_with: "suno",
			made_plan: "pro",
			model_version: "v5",
			ai_level: "ai_core",
			radio_ok: false,
			provenance_status: "no_record",
			provenance_source: "c2pa",
			file_id: uuid$1(7001),
			file_status: "active",
			rights_confirmed_at: iso$1(480),
			stream_license_at: null,
			created_at: iso$1(540),
			blockers: ["No streaming permission yet", "Suno has no record of this file"]
		},
		{
			song_id: uuid$1(9010),
			title: "Demo song: Glass Orchard",
			handle: "demo_kestrel",
			made_with: "eleven_music",
			made_plan: null,
			model_version: null,
			ai_level: "ai_production",
			radio_ok: false,
			provenance_status: null,
			provenance_source: null,
			file_id: uuid$1(7002),
			file_status: "active",
			rights_confirmed_at: iso$1(180),
			stream_license_at: iso$1(180),
			created_at: iso$1(180),
			blockers: ["Not checked yet"]
		},
		{
			song_id: uuid$1(9020),
			title: "Demo song: Seventh Floor 2",
			handle: "demo_mira",
			made_with: "treblo",
			made_plan: null,
			model_version: null,
			ai_level: "ai_generated",
			radio_ok: false,
			provenance_status: "error",
			provenance_source: "c2pa",
			file_id: uuid$1(7003),
			file_status: "active",
			rights_confirmed_at: null,
			stream_license_at: null,
			created_at: iso$1(1560),
			blockers: ["Rights not confirmed by the artist", "The check failed, try again later"]
		}
	];
	const errorGroups = [
		{
			fingerprint: "demo-fp-1",
			source: "web",
			message: "Demo error: Cannot read properties of undefined (reading 'title')",
			count: 41,
			first_seen: iso$1(7200),
			last_seen: iso$1(9),
			last_path: "/songs/:id",
			last_release: "onus-v2 6cd6719",
			status: "open",
			spark: [
				2,
				4,
				3,
				8,
				6,
				9,
				9
			]
		},
		{
			fingerprint: "demo-fp-2",
			source: "tapedeck",
			message: "Demo error: R2 upload timed out after 30 s",
			count: 12,
			first_seen: iso$1(2880),
			last_seen: iso$1(180),
			last_path: null,
			last_release: "tapedeck 0.1.12",
			status: "open",
			spark: [
				0,
				0,
				0,
				0,
				5,
				4,
				3
			]
		},
		{
			fingerprint: "demo-fp-3",
			source: "android",
			message: "Demo error: MediaSession lost focus during a host break",
			count: 5,
			first_seen: iso$1(8640),
			last_seen: iso$1(1200),
			last_path: "/radio",
			last_release: "android build 36",
			status: "open",
			spark: [
				1,
				0,
				1,
				2,
				0,
				1,
				0
			]
		},
		{
			fingerprint: "demo-fp-4",
			source: "worker",
			message: "Demo error: host break cache miss for channel heavy",
			count: 3,
			first_seen: iso$1(5760),
			last_seen: iso$1(1440),
			last_path: "/radio/host-break",
			last_release: "worker 36fd29e",
			status: "resolved",
			spark: [
				0,
				1,
				1,
				1,
				0,
				0,
				0
			]
		},
		{
			fingerprint: "demo-fp-5",
			source: "web",
			message: "Demo error: ResizeObserver loop completed with undelivered notifications",
			count: 220,
			first_seen: iso$1(10080),
			last_seen: iso$1(30),
			last_path: "/explore",
			last_release: "onus-v2 6cd6719",
			status: "ignored",
			spark: [
				30,
				28,
				35,
				31,
				33,
				29,
				34
			]
		}
	];
	const errorEvents = (fp) => Array.from({ length: fp === "demo-fp-1" ? 6 : 3 }, (_, i) => ({
		at: iso$1(9 + i * 130),
		path: errorGroups.find((g) => g.fingerprint === fp)?.last_path ?? null,
		release: errorGroups.find((g) => g.fingerprint === fp)?.last_release ?? null,
		stack: `Demo stack\n    at SongHeader (assets/SongDetail-demo.js:12:${40 + i})\n    at renderWithHooks (assets/react-dom-demo.js:1:2210)\n    at beginWork (assets/react-dom-demo.js:1:5531)`
	}));
	const ADMIN_FLAGS = [
		{
			key: "discord_link",
			enabled: true,
			label: "Discord link",
			description: "Off hides the Discord link and bridge mentions on the site.",
			updated_at: iso$1(4320),
			updated_by: uuid$1(1)
		},
		{
			key: "hosts",
			enabled: true,
			label: "AI radio hosts",
			description: "Off skips host breaks on the radio even when the keys are set.",
			updated_at: iso$1(300),
			updated_by: uuid$1(1)
		},
		{
			key: "signups",
			enabled: true,
			label: "New sign-ups",
			description: "Off hides the sign-up form (sign-in still works).",
			updated_at: null,
			updated_by: null
		},
		{
			key: "song_files",
			enabled: true,
			label: "Song file uploads",
			description: "Off pauses Add song files for everyone except owners.",
			updated_at: iso$1(45),
			updated_by: uuid$1(1)
		}
	];
	const team = [
		{
			user_id: uuid$1(1),
			handle: "demo_you",
			display_name: "Demo You",
			role: "owner",
			added_at: iso$1(57600),
			added_by_handle: null
		},
		{
			user_id: uuid$1(2),
			handle: "demo_creator",
			display_name: "Demo Creator",
			role: "moderator",
			added_at: iso$1(8640),
			added_by_handle: "demo_you"
		},
		{
			user_id: uuid$1(5),
			handle: "demo_tidewater",
			display_name: "Demo Tidewater",
			role: "curator",
			added_at: iso$1(2880),
			added_by_handle: "demo_you"
		}
	];
	const AUDIT_ACTIONS = [
		[
			"mod.hide",
			"song",
			() => uuid$1(9014),
			{ note: "Demo note: reported 4 times as not their song" }
		],
		[
			"mod.dismiss",
			"post",
			() => uuid$1(6104),
			{}
		],
		[
			"provenance.approve",
			"song",
			() => uuid$1(9003),
			{ note: "Demo note: Pro plan receipt checked" }
		],
		[
			"flag.set",
			"flag",
			() => "song_files",
			{
				from: false,
				to: true
			}
		],
		[
			"user.ban",
			"user",
			() => uuid$1(23),
			{
				days: 7,
				reason: "Demo reason: spam in chat"
			}
		],
		[
			"role.set",
			"user",
			() => uuid$1(5),
			{
				handle: "demo_tidewater",
				to: "curator"
			}
		],
		[
			"error.set",
			"error",
			() => "demo-fp-4",
			{
				from: "open",
				to: "resolved"
			}
		],
		[
			"provenance.reset",
			"song",
			() => uuid$1(9001),
			{ note: "Demo note: new file uploaded, check again" }
		],
		[
			"stream.set",
			"radio",
			() => "stream",
			{ on: true }
		]
	];
	let auditRows = Array.from({ length: 236 }, (_, i) => {
		const [action, target_type, target, detail] = AUDIT_ACTIONS[i % AUDIT_ACTIONS.length];
		return {
			id: 236 - i,
			at: iso$1(20 + i * 47),
			actor_handle: i % 4 === 1 ? "demo_creator" : "demo_you",
			action,
			target_type,
			target_id: target(),
			detail
		};
	});
	let auditNext = 237;
	const audit = (action, target_type, target_id, detail = {}) => {
		auditRows = [{
			id: auditNext++,
			at: (/* @__PURE__ */ new Date()).toISOString(),
			actor_handle: "demo_you",
			action,
			target_type,
			target_id,
			detail
		}, ...auditRows];
	};
	const CHANNELS = [
		{
			channel_id: "onus",
			name: "ONUS Radio"
		},
		{
			channel_id: "heavy",
			name: "ONUS Heavy"
		},
		{
			channel_id: "beats",
			name: "ONUS Beats"
		},
		{
			channel_id: "drift",
			name: "ONUS Drift"
		},
		{
			channel_id: "picks",
			name: "Curator Picks"
		}
	];
	const radioSettings = {
		id: 1,
		stream_enabled: true,
		updated_at: iso$1(360),
		updated_by: uuid$1(1)
	};
	const search = (rows, q, keys) => {
		const s = String(q ?? "").trim().toLowerCase().replace(/^@/, "");
		return s ? rows.filter((r) => keys.some((k) => String(r[k] ?? "").toLowerCase().includes(s))) : rows;
	};
	const page = (rows, args) => {
		const offset = Number(args.p_offset ?? 0);
		const limit = Number(args.p_limit ?? 50);
		return {
			total: rows.length,
			rows: rows.slice(offset, offset + limit)
		};
	};
	function overview() {
		const series = Array.from({ length: 30 }, (_, i) => ({
			day: dayStr(29 - i),
			signups: wave(i, 6, 4, .8, .25),
			songs: wave(i, 18, 10, .55, .6),
			plays: wave(i, 220, 90, .45, 6),
			listen_minutes: wave(i, 900, 380, .4, 22)
		}));
		const last = series[series.length - 1];
		return {
			kpis: {
				members: users.length + 1180,
				members_7d: 46,
				songs: 4210,
				songs_7d: 188,
				files: 1312,
				files_7d: 97,
				listeners_now: 23,
				plays_24h: last.plays,
				listen_minutes_24h: last.listen_minutes,
				open_reports: modItems.filter((m) => m.status === "open").length,
				open_errors: errorGroups.filter((g) => g.status === "open").length,
				provenance_waiting: provenance.length
			},
			series,
			recent: [
				[
					"file",
					4,
					9003
				],
				[
					"signup",
					11,
					null,
					12
				],
				[
					"song",
					26,
					9008
				],
				[
					"song",
					40,
					9011
				],
				[
					"file",
					63,
					9004
				],
				[
					"signup",
					90,
					null,
					10
				],
				[
					"song",
					130,
					9012
				],
				[
					"file",
					190,
					9009
				],
				[
					"signup",
					260,
					null,
					11
				],
				[
					"song",
					320,
					9013
				]
			].map(([kind, mins, songN, userN]) => {
				const song = songN ? songs$1[songN - 9e3] : null;
				const user = userN ? users[userN - 1] : null;
				return song ? {
					at: iso$1(mins),
					kind,
					label: song.title,
					handle: song.handle,
					song_id: song.id,
					user_id: song.owner_id
				} : {
					at: iso$1(mins),
					kind,
					label: `${user.display_name} joined`,
					handle: user.handle,
					user_id: user.id
				};
			})
		};
	}
	function analytics(args) {
		const days = [
			7,
			30,
			90
		].includes(Number(args.p_days)) ? Number(args.p_days) : 30;
		const series = Array.from({ length: days }, (_, i) => ({
			day: dayStr(days - 1 - i),
			page_views: wave(i, 1400, 520, .45, 9),
			visitors: wave(i, 380, 140, .45, 2.4),
			song_plays: wave(i, 230, 90, .5, 2),
			radio_minutes: wave(i, 920, 400, .38, 8),
			signups: wave(i, 6, 4, .8, .1),
			songs: wave(i, 18, 9, .6, .2),
			likes: wave(i, 75, 30, .5, .8)
		}));
		const signed = days === 7 ? 44 : days === 30 ? 182 : 506;
		return {
			days,
			series,
			funnel: [
				{
					step: "Signed up",
					n: signed
				},
				{
					step: "Added a song",
					n: Math.round(signed * .61)
				},
				{
					step: "Added a song file",
					n: Math.round(signed * .34)
				},
				{
					step: "Came back after a week",
					n: Math.round(signed * .27)
				}
			],
			retention: Array.from({ length: 8 }, (_, c) => ({
				cohort_week: dayStr(7 * (8 - c)),
				size: wave(c, 42, 14, 1.1),
				weeks: Array.from({ length: 8 }, (_, w) => w > 7 - c ? null : w === 0 ? 100 : Math.max(4, Math.round(58 * Math.pow(.8, w - 1) + Math.sin(c + w) * 5)))
			})),
			top_songs: songs$1.slice(0, 10).map((s, i) => ({
				song_id: s.id,
				title: s.title,
				handle: s.handle,
				plays: 420 - i * 31
			})),
			top_pages: [
				["/radio", 9120],
				["/", 7610],
				["/explore", 4402],
				["/songs/:id", 3988],
				["/u/:handle", 2210],
				["/chat/:slug", 1180],
				["/me/song-files", 860],
				["/challenges", 702],
				["/forum", 515],
				["/help", 233]
			].map(([path, views]) => ({
				path,
				views: Math.round(views * days / 30)
			})),
			sources: [
				["discord.com", 1210],
				["suno.com", 880],
				["tiktok.com", 640],
				["google.com", 420],
				["android-app", 390],
				["instagram.com", 210],
				["reddit.com", 160],
				[null, 2400]
			].map(([ref, visits]) => ({
				ref,
				visits: Math.round(visits * days / 30)
			}))
		};
	}
	function listeners() {
		const now = [
			11,
			5,
			4,
			2,
			1
		];
		const channels = CHANNELS.map((c, i) => ({
			...c,
			listeners_now: now[i],
			minutes_today: [
				1840,
				610,
				520,
				230,
				60
			][i],
			sessions_7d: [
				912,
				260,
				240,
				118,
				22
			][i],
			avg_session_min_7d: [
				24.6,
				18.2,
				31.5,
				41,
				9.4
			][i],
			peak_7d: [
				38,
				12,
				9,
				6,
				3
			][i]
		}));
		const hourStart = Math.floor(NOW / 36e5) * 36e5;
		return {
			channels,
			total_now: now.reduce((a, b) => a + b, 0),
			hourly: Array.from({ length: 24 }, (_, i) => ({
				hour: (/* @__PURE__ */ new Date(hourStart - (23 - i) * 36e5)).toISOString(),
				listeners: wave(i, 14, 10, .27)
			}))
		};
	}
	function songDetail(args) {
		const s = songs$1.find((x) => x.id === args.p_song);
		if (!s) return null;
		const n = Number(s.id.slice(-4)) - 9e3;
		const p = provenance.find((x) => x.song_id === s.id);
		const reports = modItems.filter((m) => m.kind === "song" && m.target_id === s.id);
		return {
			song: {
				...s,
				model_version: s.made_with === "suno" ? "v5" : null,
				provenance_source: p?.provenance_source ?? (s.provenance_status ? "c2pa" : null),
				provenance_checked_at: s.provenance_status ? iso$1(60 * (2 + n)) : null,
				suno_url: s.made_with === "suno" ? `https://suno.com/song/${s.id}` : null,
				source_url: s.made_with === "udio" ? "https://www.udio.com/songs/demo" : null,
				hidden_reason: s.hidden_at ? "Demo reason: reported as not their song" : null,
				on_radio_now: s.radio_ok && s.file_status === "active" && !s.hidden_at,
				comments: wave(n, 6, 5, .9)
			},
			file: s.has_file ? {
				id: uuid$1(7100 + n),
				status: s.file_status,
				on_radio: s.radio_ok,
				rights_confirmed_at: iso$1(60 * (3 + n * 9)),
				stream_license_at: s.radio_ok ? iso$1(60 * (3 + n * 9)) : null,
				has_car: n % 6 !== 1,
				duration_ms: 15e4 + n * 1700,
				report_count: 0,
				created_at: iso$1(60 * (2 + n * 9))
			} : null,
			blockers: p ? p.blockers : s.has_file && !s.radio_ok ? ["The artist has not given ONUS the streaming permission yet"] : [],
			reports: {
				open: reports.filter((r) => r.status === "open").reduce((a, r) => a + r.report_count, 0),
				total: reports.reduce((a, r) => a + r.report_count, 0),
				reasons: [...new Set(reports.flatMap((r) => r.reasons))]
			},
			plays_daily: Array.from({ length: 14 }, (_, i) => ({
				day: dayStr(13 - i),
				plays: wave(i + n, 3, 3, .6)
			})),
			audit: auditRows.filter((r) => r.target_type === "song" && r.target_id === s.id).slice(0, 20)
		};
	}
	function userDetail(args) {
		const u = userById(args.p_user);
		if (!u) return null;
		return {
			profile: u,
			counts: {
				songs: u.songs,
				files: u.files,
				comments: 14,
				posts: 6,
				likes_given: 92,
				follows: 31,
				followers: 48
			},
			bans: u.banned_until ? [{
				id: 1,
				reason: "Demo reason: spam in chat",
				banned_at: iso$1(1440),
				until: u.banned_until,
				lifted_at: null,
				banned_by_handle: "demo_you"
			}] : [],
			audit: auditRows.filter((r) => r.target_id === u.id).slice(0, 20)
		};
	}
	/** Admin RPCs by name. Writes change the demo state so the page shows what happened. */
	const ADMIN_RPCS = {
		admin_whoami: () => ({
			role: "owner",
			caps: ADMIN_ALL_CAPS,
			handle: "demo_you"
		}),
		admin_role: () => "owner",
		admin_can: () => true,
		admin_overview: overview,
		admin_analytics: analytics,
		admin_signup_sources: () => ({
			members_all: 42,
			members_30d: 18,
			answered_all: 31,
			answered_30d: 15,
			counts: [
				{
					found_via: "tiktok",
					all_time: 11,
					last_30d: 6
				},
				{
					found_via: "discord",
					all_time: 7,
					last_30d: 3
				},
				{
					found_via: "suno",
					all_time: 5,
					last_30d: 2
				},
				{
					found_via: "friend",
					all_time: 4,
					last_30d: 2
				},
				{
					found_via: "reddit",
					all_time: 2,
					last_30d: 1
				},
				{
					found_via: "other",
					all_time: 2,
					last_30d: 1
				}
			],
			other_answers: [{
				text: "demo podcast",
				n: 1
			}, {
				text: "demo playlist",
				n: 1
			}]
		}),
		admin_listeners: listeners,
		admin_mod_queue: (args) => modItems.filter((m) => args.p_status === "all" || m.status === (args.p_status ?? "open")).sort((a, b) => b.last_at.localeCompare(a.last_at)),
		admin_mod_resolve: (args) => {
			const m = modItems.find((x) => x.target_id === args.p_target);
			if (m) {
				if (args.p_action === "hide" || args.p_action === "remove_file") m.hidden = true;
				if (args.p_action === "unhide") m.hidden = false;
				m.status = args.p_action === "dismiss" ? "dismissed" : "actioned";
			}
			const song = args.p_kind === "song" ? songs$1.find((x) => x.id === args.p_target) : null;
			if (song && args.p_action === "hide") song.hidden_at = (/* @__PURE__ */ new Date()).toISOString();
			if (song && args.p_action === "unhide") song.hidden_at = null;
			audit(`mod.${args.p_action}`, args.p_kind, args.p_target, args.p_note ? { note: args.p_note } : {});
			return null;
		},
		admin_provenance_queue: () => provenance,
		admin_provenance_set: (args) => {
			const i = provenance.findIndex((p) => p.song_id === args.p_song);
			if (i >= 0 && args.p_decision !== "reset") provenance.splice(i, 1);
			audit(`provenance.${args.p_decision}`, "song", args.p_song, args.p_note ? { note: args.p_note } : {});
			return null;
		},
		admin_songs: (args) => {
			const f = args.p_filter ?? "all";
			let rows = search(songs$1, args.p_query, ["title", "handle"]);
			if (f === "hidden") rows = rows.filter((s) => s.hidden_at);
			if (f === "on_radio") rows = rows.filter((s) => s.radio_ok);
			if (f === "has_file") rows = rows.filter((s) => s.has_file);
			if (f === "no_file") rows = rows.filter((s) => !s.has_file);
			return page(rows, args);
		},
		admin_song_labels: (args) => {
			const m = args.p_missing ?? "any";
			let rows = search(songs$1, args.p_query, ["title", "handle"]).map((s, i) => ({
				id: s.id,
				title: s.title,
				handle: s.handle,
				created_at: s.created_at,
				made_with: s.made_with ?? "suno",
				model_version: s.model_version ?? (i % 3 === 0 ? "v5" : null),
				ai_level: s.ai_level ?? null
			}));
			if (m === "ai_level") rows = rows.filter((s) => !s.ai_level);
			if (m === "model") rows = rows.filter((s) => !s.model_version);
			if (m === "either") rows = rows.filter((s) => !s.ai_level || !s.model_version);
			return page(rows, args);
		},
		admin_song_labels_set: (args) => {
			const n = Array.isArray(args.p_songs) ? args.p_songs.length : 0;
			return {
				songs: n,
				labeled: args.p_ai_level == null ? 0 : n,
				model_set: args.p_model == null ? 0 : n
			};
		},
		admin_users: (args) => page(search(users, args.p_query, [
			"handle",
			"display_name",
			"email"
		]), args),
		admin_user_detail: userDetail,
		admin_song_detail: songDetail,
		admin_user_ban: (args) => {
			const u = userById(args.p_user);
			if (u) u.banned_until = args.p_days ? new Date(Date.now() + Number(args.p_days) * DAY).toISOString() : "infinity";
			audit("user.ban", "user", args.p_user, {
				days: args.p_days ?? null,
				reason: args.p_reason ?? null
			});
			return null;
		},
		admin_user_unban: (args) => {
			const u = userById(args.p_user);
			if (u) u.banned_until = null;
			audit("user.unban", "user", args.p_user);
			return null;
		},
		admin_errors: (args) => errorGroups.filter((g) => args.p_status === "all" || g.status === (args.p_status ?? "open")),
		admin_error_events: (args) => errorEvents(args.p_fingerprint),
		admin_error_set: (args) => {
			const g = errorGroups.find((x) => x.fingerprint === args.p_fingerprint);
			if (g) g.status = args.p_status;
			audit("error.set", "error", args.p_fingerprint, { status: args.p_status });
			return null;
		},
		admin_health: () => ({
			db_now: (/* @__PURE__ */ new Date()).toISOString(),
			last_event_at: iso$1(1),
			events_24h: 18420,
			errors_24h: 27,
			schedule_ahead_min: 214,
			tracks: {
				active: 1240,
				hidden: 38,
				removed: 34
			},
			files_without_car: 17,
			upload_secret_set: true,
			stream_enabled: radioSettings.stream_enabled,
			flags: ADMIN_FLAGS.map((f) => ({
				key: f.key,
				enabled: f.enabled
			}))
		}),
		admin_roles_list: () => team,
		admin_role_set: (args) => {
			const handle = String(args.p_handle ?? "").replace(/^@/, "");
			const i = team.findIndex((t) => t.handle === handle);
			if (!args.p_role) {
				if (i >= 0) team.splice(i, 1);
			} else if (i >= 0) team[i].role = args.p_role;
			else {
				const u = users.find((x) => x.handle === handle);
				if (!u) throw new Error("No ONUS member has that handle.");
				team.push({
					user_id: u.id,
					handle: u.handle,
					display_name: u.display_name,
					role: args.p_role,
					added_at: (/* @__PURE__ */ new Date()).toISOString(),
					added_by_handle: "demo_you"
				});
			}
			audit("role.set", "user", handle, { role: args.p_role ?? null });
			return null;
		},
		admin_audit_list: (args) => {
			const before = args.p_before == null ? 1e400 : Number(args.p_before);
			return auditRows.filter((r) => r.id < before).slice(0, Number(args.p_limit ?? 100));
		},
		admin_flag_set: (args) => {
			const f = ADMIN_FLAGS.find((x) => x.key === args.p_key);
			if (!f) return null;
			f.enabled = args.p_enabled === true || args.p_enabled === "true";
			f.updated_at = (/* @__PURE__ */ new Date()).toISOString();
			f.updated_by = uuid$1(1);
			audit("flag.set", "flag", f.key, { enabled: f.enabled });
			return f;
		},
		__feature_flags: () => ADMIN_FLAGS,
		__radio_settings: () => radioSettings,
		__radio_set_stream: (args) => {
			radioSettings.stream_enabled = args.p_on === true;
			radioSettings.updated_at = (/* @__PURE__ */ new Date()).toISOString();
			audit("stream.set", "radio", "stream", { on: radioSettings.stream_enabled });
			return radioSettings;
		}
	};
	const ADMIN_TABLES = {
		feature_flags: ADMIN_FLAGS,
		admin_roles: team.map((t) => ({
			user_id: t.user_id,
			role: t.role,
			added_by: null,
			added_at: t.added_at
		}))
	};
	/** Routes for ssr-check (mock pass) and screenshots --mock, with text that must render. */
	const ADMIN_MOCK_ROUTES = [
		[
			"admin-overview",
			"/admin",
			"Listeners now"
		],
		[
			"admin-overview-recent",
			"/admin",
			"Demo song: Kitchen Radio"
		],
		[
			"admin-overview-deck",
			"/admin",
			"Demo song: Night Bus Home"
		],
		[
			"admin-analytics",
			"/admin/analytics",
			"Came back after a week"
		],
		[
			"admin-analytics-top",
			"/admin/analytics",
			"Demo song: Porch Light"
		],
		[
			"admin-listeners",
			"/admin/listeners",
			"ONUS Heavy"
		],
		[
			"admin-moderation",
			"/admin/moderation",
			"Demo song: Orange Room"
		],
		[
			"admin-provenance",
			"/admin/provenance",
			"Made on Suno's free plan"
		],
		[
			"admin-songs",
			"/admin/songs",
			"Demo song: Night Bus Home"
		],
		[
			"admin-labels",
			"/admin/labels",
			"Demo song: Night Bus Home"
		],
		[
			"admin-users",
			"/admin/users",
			"demo_creator"
		],
		[
			"admin-user-detail",
			`/admin/users/${uuid$1(2)}`,
			"Demo Creator"
		],
		[
			"admin-errors",
			"/admin/errors",
			"Demo error: R2 upload timed out"
		],
		[
			"admin-health",
			"/admin/health",
			"Tape Deck heartbeat"
		],
		[
			"admin-radio",
			"/admin/radio",
			"Stream switch"
		],
		[
			"admin-flags",
			"/admin/flags",
			"Song file uploads"
		],
		[
			"admin-team",
			"/admin/team",
			"demo_tidewater"
		],
		[
			"admin-audit",
			"/admin/audit",
			"provenance.approve"
		],
		[
			"admin-audit-target",
			`/admin/audit?target=${uuid$1(9003)}`,
			"Target 00000000..."
		],
		[
			"admin-song-detail",
			`/admin/songs/${uuid$1(9001)}`,
			"Demo song: Night Bus Home"
		],
		[
			"admin-song-detail-radio",
			`/admin/songs/${uuid$1(9e3)}`,
			"Made on Suno's free plan"
		],
		[
			"admin-songs-day",
			`/admin/songs?day=${dayStr(2)}`,
			"Added on"
		],
		[
			"admin-users-day",
			`/admin/users?day=${dayStr(1)}`,
			"Joined on"
		],
		[
			"admin-users-since",
			"/admin/users?since=7d",
			"Joined in the last 7 days"
		],
		[
			"admin-users-step",
			"/admin/users?step=came_back&days=90",
			"Came back after a week"
		],
		[
			"admin-users-cohort",
			`/admin/users?cohort=${dayStr(21)}`,
			"Joined the week of"
		],
		[
			"admin-user-by-handle",
			"/admin/users/@demo_kestrel",
			"Demo Kestrel"
		],
		[
			"admin-listeners-channel",
			"/admin/listeners?ch=heavy",
			"Hear ONUS Heavy"
		],
		[
			"admin-analytics-day",
			`/admin/analytics?day=${dayStr(3)}`,
			"vs the 7 day average"
		],
		[
			"admin-moderation-author",
			"/admin/moderation?status=all&author=demo_kestrel",
			"Pretending to be someone"
		],
		[
			"admin-provenance-rights",
			"/admin/provenance?show=rights",
			"Rights not confirmed"
		],
		[
			"admin-errors-release",
			"/admin/errors?status=all&release=tapedeck%200.1.12",
			"Demo error: R2 upload timed out"
		]
	];
	const ADMIN_LIVE_ROUTES = [
		["admin-overview", "/admin"],
		["admin-moderation", "/admin/moderation"],
		["admin-radio", "/admin/radio"]
	];
	/** Wall-clock time in America/Chicago to ISO (same as zonedToIso in socialLogic.ts). */
	function chicago(local) {
		const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
		const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
		const offsetAt = (t) => {
			const p = new Intl.DateTimeFormat("en-US", {
				timeZone: "America/Chicago",
				hourCycle: "h23",
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit"
			}).formatToParts(new Date(t));
			const g = (k) => Number(p.find((x) => x.type === k)?.value ?? 0);
			return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
		};
		let t = want - offsetAt(want);
		t = want - offsetAt(t);
		return new Date(t).toISOString();
	}
	const SOCIAL_TABLES = { social_posts: [
		{
			"id": "suno-bio",
			"site": "suno",
			"kind": "bio",
			"when": "2026-12-23T12:00",
			"title": "Your Suno bio and new song descriptions",
			"text": "Hear me 24/7 on ONUS Radio: onus.social",
			"media": null,
			"note": "Add to your Suno bio and to the description of new songs."
		},
		{
			"id": "x-thread",
			"site": "x",
			"kind": "thread",
			"when": "2026-12-27T10:00",
			"title": "Launch thread (5 posts)",
			"parts": [
				"I make music with AI. There was nowhere for those songs to just play, so I built a radio station. ONUS Radio is live 24/7 and anyone can send their song in.",
				"How it works: add your song, upload the file, and it joins the station. Everyone hears the same second at the same time, like real radio.",
				"It isn't only radio. Profiles, collabs (find a singer, a lyricist, cover art), feedback, chat, and a Discord that talks to the site.",
				"It works with Suno, Treblo, Google Flow Music, Eleven Music and more. Free. No money changes hands, ever.",
				"I'd love your songs on it this week. onus.social"
			],
			"media": "post-launch-1080x1350.png",
			"note": "Attach the launch image to the first post."
		},
		{
			"id": "bsky-launch",
			"site": "bluesky",
			"kind": "post",
			"when": "2026-12-27T11:00",
			"title": "Launch post",
			"text": "ONUS Radio is live: a free 24/7 station for AI musicians, played from a tape deck app on my PC. Songs come from the people who made them, and they can take them off any time. If you make music with AI tools, come hang out. onus.social",
			"media": null,
			"note": "Don't post into art hashtags."
		},
		{
			"id": "ig-reel-car",
			"site": "instagram",
			"kind": "reel",
			"when": "2026-12-27T12:00",
			"title": "Reel: the car",
			"text": "The drive home hits different when it's your song on the radio. ONUS Radio plays AI music 24/7, sent in by the people who made it. Send yours: link in bio. #aimusic #sunoai #aimusiccommunity #onusradio",
			"media": "car clip (you film it)",
			"note": "Shot: dashboard, ONUS on Android Auto, your song playing, you turn it up. Turn on AI info."
		},
		{
			"id": "threads-launch",
			"site": "threads",
			"kind": "post",
			"when": "2026-12-27T12:15",
			"title": "Launch post",
			"text": "I built a radio station for AI music, because my songs had nowhere to just play. It's live now, 24/7, and anyone can send theirs in. What are you making with? onus.social",
			"media": null,
			"note": ""
		},
		{
			"id": "fb-page-launch",
			"site": "facebook",
			"kind": "post",
			"when": "2026-12-27T13:00",
			"title": "Page post",
			"text": "ONUS Radio is live 24/7. It's a free station and community for AI musicians, and every song on air was sent in by the person who made it. Send yours at onus.social",
			"media": "post-launch-1080x1350.png",
			"note": ""
		},
		{
			"id": "tiktok-car",
			"site": "tiktok",
			"kind": "video",
			"when": "2026-12-27T18:00",
			"title": "Clip 1: the car",
			"text": "I made this song with AI and now it plays on a real 24/7 station. Anyone can send theirs in. onus.social #aimusic #sunoai #aimusiccommunity #onusradio",
			"media": "car clip (you film it)",
			"note": "On screen: POV: your AI song comes on the radio on the drive home. Turn on the AI-generated content label."
		},
		{
			"id": "ig-story",
			"site": "instagram",
			"kind": "story",
			"when": "2026-12-27T19:00",
			"title": "Story",
			"text": "Add a link sticker to onus.social and a poll: Would you put your song on the radio? Yes / Already did",
			"media": "story-launch-1080x1920.png",
			"note": ""
		},
		{
			"id": "ig-feed",
			"site": "instagram",
			"kind": "post",
			"when": "2026-12-28T12:00",
			"title": "Feed post",
			"text": "ONUS Radio is live. A free 24/7 station and community for AI musicians on any tool. Send your song and it goes on air for everyone listening. Find collabs, get feedback, hang out. Link in bio.",
			"media": "post-launch-1080x1350.png",
			"note": ""
		},
		{
			"id": "tiktok-build",
			"site": "tiktok",
			"kind": "video",
			"when": "2026-12-28T18:00",
			"title": "Clip 2: build in public",
			"text": "Day 1 of ONUS Radio. Send me your song. #aimusic #buildinpublic #sunoai",
			"media": "screen clip (you film it)",
			"note": "On screen: I built a 24/7 radio station for AI musicians. Shot: Tape Deck on your PC, cut to the radio page, cut to the car. Voice: I make songs with AI, and there was nowhere for them to just play. So I built a station. It runs off a tape deck app on my PC and plays songs people send in. It's free. onus.social"
		},
		{
			"id": "reddit-mods",
			"site": "reddit",
			"kind": "message",
			"when": "2026-12-29T09:00",
			"title": "Message to r/SunoAI mods",
			"text": "Hi, I built ONUS, a free 24/7 radio station and community for AI musicians. No money, no ads, songs are sent in by the people who made them. Would you be okay with one post introducing it, or is there a thread you'd prefer? Happy to follow whatever works for the sub.",
			"media": null,
			"note": "Read the sidebar first. Comment and help for a few days before posting links."
		},
		{
			"id": "fb-groups",
			"site": "facebook",
			"kind": "group",
			"when": "2026-12-29T12:00",
			"title": "Group post (AI music groups that allow it)",
			"text": "Hey all, I built a free 24/7 radio station for AI music and I'm looking for the first 50 artists to play. Any tool works (Suno, Treblo, Eleven Music, Flow Music). No cost, you keep your songs and can take them off any time. Happy to play yours this week: onus.social. Admins, delete if this isn't okay here.",
			"media": null,
			"note": "Read each group's rules first."
		},
		{
			"id": "discord-promo",
			"site": "discord",
			"kind": "post",
			"when": "2026-12-29T15:00",
			"title": "Self-promo channels",
			"text": "ONUS Radio is a free 24/7 station for AI music. Send your song and it plays on air for everyone listening. Any tool. onus.social",
			"media": null,
			"note": "Only in servers with a self-promo channel. Not in Suno's server unless its rules say so."
		},
		{
			"id": "yt-short",
			"site": "youtube",
			"kind": "short",
			"when": "2026-12-29T17:00",
			"title": "Short: My AI song on a 24/7 radio station (I built it)",
			"text": "ONUS Radio plays AI music 24/7, sent in by the people who made it. Free for any tool. Send yours: onus.social",
			"media": "car clip (you film it)",
			"note": "Mark altered or synthetic content at upload."
		},
		{
			"id": "reddit-sideproject",
			"site": "reddit",
			"kind": "post",
			"when": "2026-12-30T09:00",
			"title": "I built a 24/7 radio station for AI musicians",
			"text": "I make songs with AI and there was nowhere for them to just play, so I built ONUS: a station where everyone hears the same song at the same time and the songs come from the artists. It runs from a Windows playout app on my PC through Cloudflare, with a website and an Android app (it works in the car). Would love feedback on what's confusing. onus.social",
			"media": null,
			"note": "r/SideProject"
		},
		{
			"id": "reddit-megathread",
			"site": "reddit",
			"kind": "comment",
			"when": "2026-12-30T10:00",
			"title": "Megathread comment (r/AI_Music, r/aiMusic)",
			"text": "I run ONUS Radio, a free 24/7 station for AI music. Looking for the first 50 artists to play this week, any tool. onus.social",
			"media": null,
			"note": "Only in the self-promo megathread."
		},
		{
			"id": "x-single",
			"site": "x",
			"kind": "post",
			"when": "2026-12-30T12:00",
			"title": "Single post",
			"text": "Built a 24/7 radio station for AI musicians. Your song, on air, tonight. Free. onus.social",
			"media": null,
			"note": ""
		},
		{
			"id": "tiktok-ask",
			"site": "tiktok",
			"kind": "video",
			"when": "2026-12-30T18:00",
			"title": "Clip 3: the ask",
			"text": "First 50 artists get on air this week. Link in bio or onus.social #aimusic #sunoai #udio #elevenmusic",
			"media": "selfie clip (you film it)",
			"note": "On screen: Send me your AI song. I'll play it on the radio tonight. Shot: you, then the radio page."
		},
		{
			"id": "challenge-x",
			"site": "x",
			"kind": "post",
			"when": "2027-01-02T12:00",
			"title": "First weekly challenge",
			"text": "First ONUS weekly challenge is up. Make a song on this week's theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges",
			"media": null,
			"note": "Add the theme once you pick it."
		},
		{
			"id": "challenge-bsky",
			"site": "bluesky",
			"kind": "post",
			"when": "2027-01-02T12:05",
			"title": "First weekly challenge",
			"text": "First ONUS weekly challenge is up. Make a song on this week's theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges",
			"media": null,
			"note": "Add the theme once you pick it."
		},
		{
			"id": "challenge-threads",
			"site": "threads",
			"kind": "post",
			"when": "2027-01-02T12:10",
			"title": "First weekly challenge",
			"text": "First ONUS weekly challenge is up. Make a song on this week's theme with any AI tool, send it in, and the best 3 get radio play all week. onus.social/challenges",
			"media": null,
			"note": "Add the theme once you pick it."
		},
		{
			"id": "challenge-ig",
			"site": "instagram",
			"kind": "story",
			"when": "2027-01-02T12:30",
			"title": "Challenge story",
			"text": "Weekly challenge is live. Best 3 songs get radio play all week. Link sticker: onus.social/challenges",
			"media": "story-launch-1080x1920.png",
			"note": "Add the theme once you pick it."
		},
		{
			"id": "show-hn",
			"site": "hackernews",
			"kind": "post",
			"when": "2027-01-13T08:00",
			"title": "Show HN: ONUS, a 24/7 radio station for AI-made music",
			"text": "https://onus.social/radio",
			"media": null,
			"note": "Never ask friends to upvote. Be around to answer comments for a few hours."
		},
		{
			"id": "product-hunt",
			"site": "producthunt",
			"kind": "launch",
			"when": "2027-01-20T02:01",
			"title": "ONUS Radio: a 24/7 radio station and community for AI musicians",
			"text": "Tagline: Your AI song, on the radio tonight. Free, any tool.",
			"media": "post-launch-1080x1350.png",
			"note": "Product Hunt days start at 12:01 AM Pacific. Never ask friends to upvote."
		}
	].map((p) => ({
		id: p.id,
		site: p.site,
		kind: p.kind ?? "post",
		title: p.title ?? "",
		body: p.text ?? "",
		parts: p.parts ?? null,
		media: p.media ?? null,
		note: p.note ?? "",
		scheduled_at: chicago(p.when),
		auto: false,
		status: "planned",
		posted_at: null,
		post_url: null,
		last_error: null,
		claimed_at: null,
		updated_at: (/* @__PURE__ */ new Date()).toISOString()
	})) };
	const SOCIAL_MOCK_ROUTES = [
		[
			"admin-posts",
			"/admin/posts",
			"Launch thread (5 posts)"
		],
		[
			"admin-posts-bluesky",
			"/admin/posts?site=bluesky",
			"Bluesky auto-posting is off"
		],
		[
			"admin-posts-reddit",
			"/admin/posts?site=reddit",
			"I built a 24/7 radio station for AI musicians"
		]
	];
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
			budget_tokens: null,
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
			budget_tokens: null,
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
			budget_tokens: null,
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
		message: "Demo claim. I would build it around a road trip chorus.",
		price_tokens: null,
		sample_url: "https://suno.com/song/" + uuid(901),
		status: "pending",
		created_at: iso(20)
	}, {
		id: uuid(202),
		request_id: uuid(101),
		creator_id: P3.id,
		message: "Demo claim with no sample.",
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
			body: "Demo message: thanks for picking my claim!",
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
			mins: 4320,
			tool: { model_version: "v5.5" }
		},
		{
			id: uuid(702),
			owner_id: P2.id,
			n: 912,
			title: "Demo song: Night Bus Home",
			description: null,
			genres: ["House", "Electronic"],
			mins: 1800,
			tool: {
				model_version: "v4.5+",
				ai_level: "ai_generated",
				credits: "Demo credits: my lyrics, Suno vocals and instrumental, mixed by me"
			}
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
			title: "Demo song: backed birthday song",
			description: null,
			genres: ["Lo-fi"],
			mins: 17280
		},
		{
			id: uuid(706),
			owner_id: ME.id,
			title: "Demo song: Treblo Tidewater",
			description: "Demo description. Made with Treblo.",
			genres: ["Ambient"],
			mins: 28800,
			tool: {
				made_with: "treblo",
				source_url: "https://treblo.com/song/demo-tidewater",
				made_plan: "pro",
				model_version: "v2",
				ai_level: "ai_core",
				provenance_status: null
			}
		},
		{
			id: uuid(707),
			owner_id: P2.id,
			title: "Demo song: Udio Glass Harbor",
			description: null,
			genres: ["Indie"],
			mins: 30240,
			tool: {
				made_with: "udio",
				source_url: "https://www.udio.com/songs/demoGlassHarbor",
				made_plan: "standard",
				model_version: null,
				ai_level: "ai_generated",
				radio_ok: false
			}
		},
		{
			id: uuid(708),
			owner_id: P3.id,
			title: "Demo song: Eleven Orchard",
			description: null,
			genres: ["Pop"],
			mins: 31680,
			tool: {
				made_with: "eleven_music",
				source_url: null,
				made_plan: "creator",
				model_version: "v1",
				ai_level: "ai_generated",
				radio_ok: false,
				provenance_status: "verified",
				provenance_source: "eleven_watermark",
				provenance_checked_at: iso(30240)
			}
		},
		{
			id: uuid(709),
			owner_id: P3.id,
			title: "Demo song: Porch Session Take Two",
			description: "Demo description. Recorded live, no AI.",
			genres: ["Folk"],
			mins: 57600,
			tool: {
				made_with: "other",
				source_url: "https://soundcloud.com/demo-listener/porch-session-take-two",
				made_plan: null,
				model_version: null,
				ai_level: "no_ai"
			}
		}
	].map((s) => ({
		id: s.id,
		owner_id: s.owner_id,
		suno_url: s.n ? `https://suno.com/song/${uuid(s.n)}` : null,
		suno_song_id: s.n ? uuid(s.n) : null,
		title: s.title,
		description: s.description,
		genres: s.genres,
		created_at: iso(s.mins),
		made_with: "suno",
		made_plan: null,
		model_version: null,
		ai_level: null,
		credits: null,
		source_url: null,
		eleven_enterprise_license: false,
		radio_ok: true,
		provenance_status: null,
		provenance_source: null,
		provenance_checked_at: null,
		...s.tool ?? {}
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
	const COLLAB = mock_collab({
		uuid,
		iso,
		mini,
		byId,
		songs,
		profiles,
		collabs,
		ME,
		P2,
		P3
	});
	const GROWTH = mock_growth({
		uuid,
		iso,
		mini,
		byId,
		songs,
		videos,
		ME,
		P2,
		P3,
		P4
	});
	const GUESS = mock_guess({
		uuid,
		ME,
		P2,
		P3
	});
	const TRACK = mock_track();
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
		suno_plan: "pro",
		paid_download_confirmed_at: iso(90),
		radio_grace_until: null,
		stream_license_at: iso(1),
		pro_group: "none",
		stream_license_grace_until: null,
		song: {
			id: songId,
			title
		},
		...extra
	});
	const radioTracksMine = [songFileRow(2, uuid(701), ME.id, "Demo song: Porch Light", 151e3, {
		content_type: "audio/mp4",
		car_r2_key: `radio/${"2".repeat(32)}.mp3`,
		car_byte_size: 24e5,
		stream_license_at: null,
		pro_group: null,
		stream_license_grace_until: "2027-01-04T06:00:00Z"
	}), songFileRow(1, uuid(702), P2.id, "Demo song: Night Bus Home", 184e3, { explicit: true })];
	const NO_LINEUP = typeof process !== "undefined" && process.env?.MOCK_NO_LINEUP === "1";
	const demoBlock = (id, name, tagline, start, end) => ({
		id,
		name,
		tagline,
		start_min: start,
		end_min: end,
		days: null,
		genres: [],
		lean: .7
	});
	const RADIO_CHANNELS = [
		{
			id: "onus",
			name: "ONUS Radio",
			tagline: "Demo tagline: everything on ONUS, all day and all night.",
			genres: [],
			live: true,
			sort: 1,
			track_count: 3,
			blocks: [
				demoBlock("late_night", "Late Night", "Demo tagline: low lights and slow songs.", 0, 360),
				demoBlock("first_light", "First Light", "Demo tagline: easing into the day.", 360, 600),
				{
					...demoBlock("daytime", "Daytime", "Demo tagline: a bit of everything.", 600, 900),
					lean: 0
				},
				demoBlock("drive", "Drive Time", "Demo tagline: windows down.", 900, 1140),
				demoBlock("prime", "Prime Time", "Demo tagline: the loud hours.", 1140, 1440)
			],
			block_now: null,
			block_next: null
		},
		{
			id: "heavy",
			name: "ONUS Heavy",
			tagline: "Demo tagline: metal, rock and punk.",
			genres: [
				"Metal",
				"Rock",
				"Punk",
				"Hardcore",
				"Cinematic"
			],
			live: false,
			sort: 2,
			track_count: 2,
			blocks: [],
			block_now: null,
			block_next: null
		},
		{
			id: "beats",
			name: "ONUS Beats",
			tagline: "Demo tagline: hip hop, R&B and soul.",
			genres: [
				"Hip hop",
				"Rap",
				"R&B",
				"Soul",
				"Funk",
				"Trap"
			],
			live: false,
			sort: 3,
			track_count: 3,
			blocks: [],
			block_now: null,
			block_next: null
		},
		{
			id: "drift",
			name: "ONUS Drift",
			tagline: "Demo tagline: electronic, lo-fi and ambient.",
			genres: [
				"Electronic",
				"House",
				"Lo-fi",
				"Ambient"
			],
			live: false,
			sort: 4,
			track_count: 0,
			blocks: [],
			block_now: null,
			block_next: null
		},
		GROWTH.radioChannel
	];
	function radioLineup() {
		return {
			version: 1,
			station: "ONUS Radio",
			tz: "America/Chicago",
			host: { name: "Vesper" },
			channels: RADIO_CHANNELS
		};
	}
	function radioChannelNow(id) {
		const ch = RADIO_CHANNELS.find((c) => c.id === id) ?? RADIO_CHANNELS[0];
		const base = radioNow();
		const channel = {
			id: ch.id,
			name: ch.name,
			live: ch.live
		};
		if (ch.id === "onus") return {
			...base,
			channel,
			block: null,
			next_block: null
		};
		if (ch.track_count === 0) return {
			...base,
			on_air: false,
			track_count: 0,
			items: [],
			channel,
			block: null,
			next_block: null
		};
		const order = ch.id === "heavy" ? [2, 0] : [
			1,
			2,
			0
		];
		const t = base.server_now_ms;
		const items = [];
		let at = t - 4e4;
		let n = 2400 + ch.sort * 50;
		for (const i of order) {
			const tr = RADIO_TRACKS[i];
			const line = `Demo line: this is ${tr.title} on ${ch.name}.`;
			items.push({
				id: n++,
				kind: "host",
				starts_ms: at - 7e3,
				ends_ms: at,
				line,
				track: tr
			});
			items.push({
				id: n++,
				kind: "song",
				starts_ms: at,
				ends_ms: at + tr.duration_ms,
				line,
				track: tr
			});
			at += tr.duration_ms + 7e3;
		}
		return {
			...base,
			track_count: order.length,
			items: items.filter((x) => x.ends_ms > t),
			channel,
			block: null,
			next_block: null
		};
	}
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
	const chatRooms = [
		{
			id: uuid(5101),
			slug: "general",
			name: "General",
			about: "Demo room: say hi, talk about music.",
			sort: 1,
			enabled: true,
			discord_channel_id: "112233445566778899",
			linked_at: iso(600),
			created_at: iso(900)
		},
		{
			id: uuid(5102),
			slug: "collabs",
			name: "Collabs",
			about: "Demo room: find people to make songs with.",
			sort: 2,
			enabled: true,
			discord_channel_id: null,
			linked_at: null,
			created_at: iso(900)
		},
		{
			id: uuid(5103),
			slug: "feedback",
			name: "Feedback on songs",
			about: "Demo room: honest, kind feedback.",
			sort: 3,
			enabled: true,
			discord_channel_id: null,
			linked_at: null,
			created_at: iso(900)
		}
	];
	const chatMsg = (n, room, extra) => ({
		id: uuid(5200 + n),
		room_id: room,
		source: "onus",
		author_id: null,
		discord_author_name: null,
		discord_author_avatar_url: null,
		reply_to: null,
		created_at: iso(60 - n),
		edited_at: null,
		author: null,
		...extra
	});
	const chatMessages = [
		chatMsg(1, uuid(5101), {
			author_id: P2.id,
			author: mini(P2),
			body: "Demo hello from the General room."
		}),
		chatMsg(2, uuid(5101), {
			source: "discord",
			discord_author_name: "Demo Discord Friend",
			discord_author_avatar_url: "https://cdn.discordapp.com/embed/avatars/2.png",
			body: "Demo message from Discord: who is working on a chorus tonight?"
		}),
		chatMsg(3, uuid(5101), {
			author_id: ME.id,
			author: mini(ME),
			body: "Demo reply: me, a slow one.",
			reply_to: uuid(5202)
		}),
		chatMsg(4, uuid(5102), {
			author_id: P3.id,
			author: mini(P3),
			body: "Demo: looking for a singer for a lo-fi track."
		})
	];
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
			...GIFTS.notifications,
			...COLLAB.notifications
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
		...TREND.tables,
		...COLLAB.tables,
		...GROWTH.tables,
		...TRACK.tables,
		chat_rooms: chatRooms,
		chat_messages: chatMessages,
		...ADMIN_TABLES,
		...SOCIAL_TABLES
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
		...COLLAB.rpcs,
		...GROWTH.rpcs,
		...TRACK.rpcs,
		...GUESS.rpcs,
		...ADMIN_RPCS,
		radio_now: () => radioNow(),
		song_file_license: (args) => {
			const row = radioTracksMine.find((r) => r.id === args.p_track);
			if (row) Object.assign(row, {
				stream_license_at: (/* @__PURE__ */ new Date()).toISOString(),
				stream_license_grace_until: null,
				pro_group: args.p_pro
			});
			return row ?? null;
		},
		song_file_license_all: (args) => {
			const waiting = radioTracksMine.filter((r) => r.uploader_id === ME.id && !r.stream_license_at);
			waiting.forEach((r) => Object.assign(r, {
				stream_license_at: (/* @__PURE__ */ new Date()).toISOString(),
				stream_license_grace_until: null,
				pro_group: args.p_pro
			}));
			return waiting.length;
		},
		...NO_LINEUP ? {} : {
			radio_lineup: () => radioLineup(),
			radio_channel_now: (args) => radioChannelNow(args.p_channel)
		},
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
		`${uuid(706)}`,
		`${uuid(707)}`,
		`${uuid(708)}`,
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
		...TREND.mockRoutes,
		...COLLAB.mockRoutes,
		...GROWTH.mockRoutes,
		...TRACK.mockRoutes,
		...GUESS.routes,
		...ADMIN_MOCK_ROUTES,
		...SOCIAL_MOCK_ROUTES
	];
	[
		...IDEAS_B.liveRoutes,
		...GIFTS.liveRoutes,
		...CONVO.liveRoutes,
		...TREND.liveRoutes,
		...COLLAB.liveRoutes,
		...GROWTH.liveRoutes,
		...GUESS.liveRoutes,
		...ADMIN_LIVE_ROUTES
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
	const BULK = q.get("bulk") === "1";
	const LEFT = Number(q.get("left") ?? 14);
	if (BULK) [
		"Demo: Paper Lanterns",
		"Demo: Slow Motor",
		"Demo: Slow Motor?",
		"Demo: Harbor Lights (Remastered)",
		"Demo: Kitchen Radio",
		"Demo: Seventh Floor",
		"Demo: 🌙 Moon Errand"
	].forEach((title, i) => {
		tables.songs.push({
			id: uuid(3100 + i),
			owner_id: fakeSession().user.id,
			suno_url: `https://suno.com/song/${uuid(3200 + i)}`,
			suno_song_id: uuid(3200 + i),
			title,
			description: null,
			genres: ["Demo"],
			created_at: (/* @__PURE__ */ new Date(Date.now() - i * 36e5)).toISOString()
		});
	});
	if (q.get("standing") === "1") tables.standing_rights = [{
		id: uuid(3300),
		user_id: fakeSession().user.id,
		plan: "pro",
		pro_group: "none",
		made_and_paid: true,
		stream_license: true,
		declared_at: (/* @__PURE__ */ new Date(Date.now() - 864e5)).toISOString(),
		revoked_at: null
	}];
	function silentWav(seconds) {
		const rate = 8e3, n = rate * seconds, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
		const w = (o, t) => {
			for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i));
		};
		w(0, "RIFF");
		v.setUint32(4, 36 + n, true);
		w(8, "WAVE");
		w(12, "fmt ");
		v.setUint32(16, 16, true);
		v.setUint16(20, 1, true);
		v.setUint16(22, 1, true);
		v.setUint32(24, rate, true);
		v.setUint32(28, rate, true);
		v.setUint16(32, 1, true);
		v.setUint16(34, 8, true);
		w(36, "data");
		v.setUint32(40, n, true);
		new Uint8Array(buf, 44).fill(128);
		return buf;
	}
	if (BULK && q.get("demofiles") === "1") {
		const names = [
			"Demo Paper Lanterns.wav",
			`${uuid(3205)}.mp3`,
			"Demo Slow Motor.wav",
			"Demo Harbor Lights.wav",
			"Demo Kitchen Radio (1).wav",
			"Demo Kitchen Radio.wav",
			"track 07.wav"
		];
		const drop = () => {
			const input = document.querySelector("input[type=\"file\"][multiple]");
			if (!input) return void setTimeout(drop, 300);
			const dt = new DataTransfer();
			names.forEach((n, i) => dt.items.add(new File([silentWav(31 + i)], n, { type: n.endsWith(".mp3") ? "audio/mpeg" : "audio/wav" })));
			input.files = dt.files;
			input.dispatchEvent(new Event("change", { bubbles: true }));
		};
		setTimeout(drop, 1500);
	}
	const realFetch = window.fetch.bind(window);
	window.fetch = async (input, init = {}) => {
		const req = input instanceof Request ? input : null;
		const url = req ? req.url : String(input);
		const method = (init.method ?? req?.method ?? "GET").toUpperCase();
		if (url.startsWith(`https://lskrhgtxospgnjucjtdp.supabase.co/rest/v1/rpc/song_file_allowance`)) return new Response(JSON.stringify(LEFT), {
			status: 200,
			headers: { "content-type": "application/json" }
		});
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
			if (!BULK) document.body.appendChild(note);
			for (let i = 1; i <= 5; i++) {
				await new Promise((r) => setTimeout(r, q.get("slow") === "1" ? 2500 : 120));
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
	{
		const rate = 8e3, n = rate * 30, buf = /* @__PURE__ */ new ArrayBuffer(240044), v = new DataView(buf);
		const w = (o, t) => {
			for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i));
		};
		w(0, "RIFF");
		v.setUint32(4, 240036, true);
		w(8, "WAVE");
		w(12, "fmt ");
		v.setUint32(16, 16, true);
		v.setUint16(20, 1, true);
		v.setUint16(22, 1, true);
		v.setUint32(24, rate, true);
		v.setUint32(28, rate, true);
		v.setUint16(32, 1, true);
		v.setUint16(34, 8, true);
		w(36, "data");
		v.setUint32(40, n, true);
		const notes = [
			220,
			277.18,
			329.63,
			440,
			329.63,
			277.18,
			246.94,
			293.66
		];
		const out = new Uint8Array(buf, 44);
		for (let i = 0; i < n; i++) {
			const t = i / rate, f = notes[Math.floor(t * 2) % notes.length], env = 1 - t * 2 % 1 * .7;
			out[i] = 128 + Math.round(40 * env * Math.sin(2 * Math.PI * f * t) + 12 * Math.sin(2 * Math.PI * (f / 2) * t));
		}
		globalThis.__ONUS_DEMO_CLIP__ = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
	}
})();
