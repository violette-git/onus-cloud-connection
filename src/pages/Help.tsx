import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { DisplaySettings } from "../components/DisplaySettings";

const SECTIONS: Array<{ id: string; title: string }> = [
  { id: "what", title: "What ONUS is" },
  { id: "requests", title: "Asking for a custom song" },
  { id: "pitches", title: "Making songs for others" },
  { id: "collabs", title: "Collabs" },
  { id: "collaborators", title: "Collaborators on a profile" },
  { id: "songs", title: "Sharing your songs" },
  { id: "drafts", title: "If you get interrupted" },
  { id: "display", title: "Calmer, easier display" },
  { id: "words", title: "Words we use" },
  { id: "more", title: "Still stuck?" },
];

const WORDS: Array<[string, ReactNode]> = [
  ["Request", "A post asking creators to make a custom song for you. It says what the song is for, the mood, your token budget and when you need it."],
  ["Brief", "The part of a request that describes the song you want, in your own words."],
  ["Song tokens", "What people put toward making a song on Suno. ONUS only records how many; the tokens themselves stay on Suno."],
  ["Token budget", "How many song tokens the requester plans to put toward the song. Leave it empty for an open budget."],
  ["Pitch", "An offer to make the song in a request: a short note, the song tokens the creator asks for and, if you like, a sample of your work."],
  ["Accept a pitch", "The requester picks one creator. The request then moves to In progress and stops taking pitches."],
  ["Deliver", "The creator shares the finished song by pasting its Suno link on the request."],
  ["Approve", "The requester says the delivered song is right. The request is then Completed."],
  ["Collab", "Short for collaboration: making a song together. A collab post says what kind of help you are looking for."],
  ["Collaborator", "Someone a person has finished something with on ONUS: a delivered song request, a revealed relay or a confirmed song link. Listed on their profile."],
  ["Featured", "Up to 6 songs and videos a person picks to show first on their profile, in the order they choose. Set them in Settings."],
  ["Profile color", "The color that tints a profile's banner and badges. Pick one of the presets or any color you like; ONUS keeps text in it readable."],
  ["Suno link", <>The web address of a song on Suno. It starts with https://suno.com/</>],
  ["Handle", "Your public name on ONUS, shown with an @ in front, like @your_name. It is also part of your page link."],
  ["Follow", "Puts someone's songs and posts in your Home feed. They get a notification."],
  ["Feed", "Your Home page: new songs and posts from people and genres you follow."],
  ["Forum topic", "A conversation in the forum. Anyone signed in can reply."],
  ["Inbox", "Private messages between you and one other person."],
  ["Notifications", "A list of things that happened to you: follows, likes, replies, pitches, deliveries, and news about things you made or joined, like a relay turn or a family tree link."],
  ["Make", <>The menu item that gathers the ways to make songs with other people: recipes, relays, collabs, song requests and sealed songs. <Link to="/make" className="link">Open Make</Link></>],
  ["Play", <>The menu item for the listening games: Take Lineups, Prompt Detective and the Happy Accident Vault. <Link to="/play" className="link">Open Play</Link></>],
  ["Family tree", "Where a song came from and what came after it. Older songs sit above, newer songs below. Open it from any song page."],
  [
    "Parent song",
    "An older song that a newer song came from, for example the song it remixes or covers. The newer song's creator names it, and the parent's creator confirms it.",
  ],
  ["Style prompt", "The words you type in Suno's style box to describe the sound, like warm tape soul, brushed drums, slow."],
  ["Style tag", "One short part of a style prompt, like dusty soul or female vocals."],
  ["Section tag", "A part of the song in square brackets, like [Verse] or [Chorus]. Suno reads them from the lyrics box. A recipe's structure tags are its section tags, in order."],
  ["Recipe", <>The style prompt and section tags behind a song, shared so others can try them. Lyrics stay private unless the author shares them. <Link to="/recipes" className="link">See recipes</Link></>],
  ["Fork", "Your own copy of someone's recipe, to change as you like. It always credits the original recipe and its author."],
  ["Yield", "How many songs were made from a recipe. Each of those songs credits the recipe's author."],
  ["Relay", <>A word game for 4 to 8 players. Each adds one piece while seeing only the piece before theirs. The last player makes the song on Suno, then everyone sees the whole chain. <Link to="/relays" className="link">See relays</Link></>],
  ["Piece", "One player's part of a relay: a style tag (a few words for the sound), a lyric line, or a section tag like [Chorus]."],
  ["Take", "One version of a song. Suno often makes several takes from the same prompt, and each one sounds a bit different."],
  ["Lineup", "A Take Lineup: a creator shares 2 to 4 takes of one prompt and listeners vote for the best one. Names are hidden and the order is shuffled for each listener, so people judge by ear. Find them under Play."],
  ["Keeper", "The take a lineup picks. Usually it is the one with the most votes, but the creator has the final say. The other takes are kept as alternate takes."],
  ["Happy accident", "A moment where the AI did something nobody asked for, like a surprise key change or a stray ad lib. Mark one on a song page by its time, like 1:23. All of them are collected in the Happy Accident Vault."],
  [
    "Weather takes",
    "Other takes of one song, each tied to a moment like morning, late night, rain or the first cold day. The song page cues the take that fits your clock. Press Match my weather to fit your weather too; your place stays on your device. The creator sets them up on their own song page.",
  ],
  [
    "ONUS Radio",
    <>
      The ONUS station, on all day and all night, that everyone hears at the same moment, wherever they are. Creators send in their own songs as the audio file they
      downloaded from Suno with a paid plan, and the host, Vesper, says a line between songs. Press Tune in to listen. <Link to="/radio" className="link">Open the radio</Link>
    </>,
  ],
  [
    "Channels",
    "ONUS Radio has a few channels: the main ONUS Radio channel plays everything, and the others each stick to a few genres. Pick one on the radio page. Your choice stays on your device, and everyone on the same channel hears the same second.",
  ],
  [
    "Time blocks",
    "Parts of the day on a channel, like Late Night from 12 AM to 6 AM or Drive Time in the afternoon. Each block leans toward a different sound. The radio page shows them in your own time; the station keeps Central Time.",
  ],
  ["Host voice", "On the radio, your device reads the host's lines out loud in its own built-in voice. Turn it off to just read them on screen."],
  ["Me too", "A button on a happy accident. Press it if you heard the same surprise. The vault shows the ones with the most me too votes first."],
  ["Case", "A Prompt Detective game: a song whose style prompt is hidden. Players guess the style tags and get one point for each real tag they match."],
  ["Reveal", "The moment a case ends. Guessing stops, and everyone can see the real prompt and the top detectives."],
  ["Sealed song", <>A song given as a gift on a private page that only its link opens. Seal a song you made from the song page, a delivered request or <Link to="/seals" className="link">Sealed songs</Link>. Anyone who has the link can open it, so send it only to the person it is for.</>],
  ["Unlock date", "The day a sealed song opens. Before then the page only shows the date and a countdown. Keep the song unlisted on Suno until that day."],
  ["Unwrap", "Opening a sealed song in three steps, one button each: the title and a message, then one line from the song, then the song itself. Show everything now skips the steps."],
  ["Chip-In", "A song request that a group puts song tokens toward, together. The requester turns it on and sets a goal. Everyone who pledges is credited as Made with on the finished song."],
  ["Pledge", "A promise of song tokens toward a Chip-In song. ONUS only writes down how many; the tokens themselves stay on Suno. You can change or take back a pledge while Chip-In is open."],
  ["Memory", "One memory or line you add with a pledge. Only the requester and the creator see it, and the creator may use it in the song."],
  ["Made with", "The credit on a finished Chip-In song. It names everyone who pledged song tokens toward it."],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <h2 id={`${id}-h`}>{title}</h2>
      {children}
    </section>
  );
}

export default function HelpPage() {
  return (
    <div className="container-onus py-12 sm:py-16">
      <article className="mx-auto max-w-2xl">
        <p className="eyebrow mb-2">Help</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">How ONUS works</h1>
        <p className="mt-3 text-base leading-relaxed text-fg-soft">Short, plain answers. Each part stands on its own, so you can jump straight to what you need.</p>

        <nav aria-label="On this page" className="mt-8 rounded-card border border-ink-600 bg-ink-900 px-5 py-4">
          <p className="text-sm font-semibold text-fg">On this page</p>
          <ol className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="link inline-flex min-h-[28px] items-center">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10 text-base leading-relaxed text-fg-soft [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:mt-2 [&_ol.steps]:list-decimal [&_ol.steps]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          <Section id="what" title="What ONUS is">
            <p>
              ONUS is a place for people who make music with Suno. You can share songs, follow musicians, talk in the forum, find people to make music
              with, and ask creators to make a custom song for you. ONUS is independent and not part of Suno.
            </p>
          </Section>

          <Section id="requests" title="Asking for a custom song">
            <p>This is called a request. It takes four steps:</p>
            <ol className="steps mt-2">
              <li>
                <strong className="text-fg">Post a request.</strong> Say what the song is for, the mood, your token budget and when you need it.{" "}
                <Link to="/requests/new" className="link">
                  Request a song
                </Link>
              </li>
              <li>
                <strong className="text-fg">Read the pitches.</strong> Creators send pitches: offers with a short note, the song tokens they ask for and often a sample. You get a
                notification for each one.
              </li>
              <li>
                <strong className="text-fg">Accept one pitch.</strong> The creator you pick makes the song. You can message them at any time.
              </li>
              <li>
                <strong className="text-fg">Listen and approve.</strong> When they deliver, listen on the request page. Approve it if it is right, or ask
                for changes.
              </li>
            </ol>
            <p className="mt-3">Each request page shows a progress bar with the step you are on and what happens next.</p>
          </Section>

          <Section id="pitches" title="Making songs for others">
            <ol className="steps">
              <li>
                Look through{" "}
                <Link to="/requests" className="link">
                  song requests
                </Link>{" "}
                and open one you like.
              </li>
              <li>Send a pitch: a short note on how you would make it, the song tokens you ask for, and a Suno song link to similar work if you have one.</li>
              <li>If the requester accepts your pitch, make the song on Suno.</li>
              <li>Paste the song's Suno link in the Deliver form on the request. You can send a new version if they ask for changes.</li>
            </ol>
            <p className="mt-3">You can withdraw a pitch until the requester picks someone.</p>
          </Section>

          <Section id="collabs" title="Collabs">
            <p>
              A collab is a song you make together. Post what you need, like vocals, lyrics, a beat or cover art, and other creators reply with a link to
              their work. When you have found the right people, close the post.{" "}
              <Link to="/collabs" className="link">
                See collabs
              </Link>
            </p>
          </Section>

          <Section id="collaborators" title="Collaborators on a profile">
            <p>The Collaborators tab on a profile lists people that person has finished something with on ONUS. Only real, public work counts:</p>
            <ul>
              <li>A song request where one made the song for the other, once it was delivered.</li>
              <li>A prompt relay they both wrote a piece of, once the song was revealed.</li>
              <li>A family tree link between their songs that the parent song&apos;s creator confirmed.</li>
            </ul>
            <p className="mt-3">
              Replies to a collab post do not count on their own, because nobody accepts them. Private things, like pitches and sealed songs, never show.{" "}
              <Link to="/explore?tab=musicians&open=collabs" className="link">
                Find people open to collabs
              </Link>
            </p>
          </Section>

          <Section id="songs" title="Sharing your songs">
            <p>
              Your songs live on Suno. To share one here, copy its link on Suno (it starts with https://suno.com/) and paste it on the{" "}
              <Link to="/songs/new" className="link">
                Add a song
              </Link>{" "}
              page, then give it a title. It plays on ONUS with Suno's own player.
            </p>
          </Section>

          <Section id="drafts" title="If you get interrupted">
            <ul>
              <li>When you are signed in, the forms for requests, pitches, songs, collabs, forum topics, posts, replies, messages, recipes, relays, family links, lineups, cases and guesses, happy accidents, sealed songs, Chip-In requests and pledges keep a draft as you type.</li>
              <li>Come back to the same page later and your words are still there. The form says when it brought back a draft.</li>
              <li>Press Start over to clear a draft. You can undo that for a few seconds.</li>
              <li>Drafts stay in this browser only, and are removed when you sign out.</li>
              <li>Nothing on ONUS signs you out for being slow. There are no time limits on forms.</li>
            </ul>
          </Section>

          <Section id="display" title="Calmer, easier display">
            <p className="mb-5">Turn these on if motion, busy backgrounds or small text make ONUS harder to use. You can also find them in Settings.</p>
            <div className="rounded-card border border-ink-600 bg-ink-900 p-5">
              <DisplaySettings />
            </div>
          </Section>

          <Section id="words" title="Words we use">
            <dl className="space-y-4">
              {WORDS.map(([term, meaning]) => (
                <div key={term}>
                  <dt className="font-semibold text-fg">{term}</dt>
                  <dd className="mt-0.5">{meaning}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section id="more" title="Still stuck?">
            <p>
              Ask in the{" "}
              <Link to="/forum?category=help" className="link">
                Help part of the forum
              </Link>
              . Other members and the ONUS team read it. If something looks wrong or unsafe, use the Report button next to it.
            </p>
          </Section>
        </div>
      </article>
    </div>
  );
}
