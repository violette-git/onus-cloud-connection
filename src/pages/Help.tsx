import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { DisplaySettings } from "../components/DisplaySettings";
import { inPhoneApp } from "../lib/keepFiles";
import { canShareIn } from "../native/shareIn";

const SECTIONS: Array<{ id: string; title: string }> = [
  { id: "what", title: "What ONUS is" },
  { id: "requests", title: "Asking for a song" },
  { id: "pitches", title: "Filling requests for others" },
  { id: "collabs", title: "Collabs" },
  { id: "collaborators", title: "Collaborators on a profile" },
  { id: "songs", title: "Sharing your songs" },
  { id: "drafts", title: "If you get interrupted" },
  { id: "display", title: "Calmer, easier display" },
  { id: "words", title: "Words we use" },
  { id: "more", title: "Still stuck?" },
];

const WORDS: Array<[string, ReactNode]> = [
  ["Request", "A post on the request board asking an artist to make a song. It says what the song is for, the mood and when you would like it. Nobody pays for a request."],
  ["Brief", "The part of a request that describes the song you want, in your own words."],
  ["Claim", "An artist saying they want to fill a request: a short note and, if they like, a Suno link to a sample of their work. There is no price."],
  ["Accept a claim", "The requester picks one artist. The request then moves to In progress and stops taking claims."],
  ["Deliver", "The artist shares the finished song by pasting its Suno link on the request."],
  ["Approve", "The requester says the delivered song is right. The request is then Completed."],
  ["Collab", "Short for collaboration: making a song together. A collab post says what kind of help you are looking for."],
  ["Collaborator", "Someone a person has finished something with on ONUS: a delivered song request, a revealed relay or a confirmed song link. Listed on their profile."],
  ["Featured", "Up to 6 songs and videos a person picks to show first on their profile, in the order they choose. Set them in Settings."],
  ["Profile color", "The color that tints a profile's banner and badges. Pick one of the presets or any color you like; ONUS keeps text in it readable."],
  ["Suno link", <>The web address of a song on Suno. Open the song there and choose Share, then Copy link. It starts with https://suno.com/</>],
  ["Handle", "Your public name on ONUS, shown with an @ in front, like @your_name. It is also part of your page link."],
  ["Follow", "Puts someone's songs and posts in your Home feed. They get a notification."],
  ["Feed", "Your Home page: new songs and posts from people and genres you follow."],
  ["Forum topic", "A conversation in the forum. Anyone signed in can reply."],
  ["Inbox", "Private messages between you and one other person."],
  ["Notifications", "A list of things that happened to you: follows, likes, replies, claims, deliveries, song reviews, and news about things you made or joined, like a relay turn or a family tree link."],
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
  [
    "Review swap",
    <>
      A trade of honest reviews. Put your song in line and three artists write what works and what they would change. Your first song goes in on trust. After that you
      review three songs for each one you send. Reviews are private between the two of you. <Link to="/swap" className="link">Open Review swap</Link>
    </>,
  ],
  ["Founding artist", "A badge for the first 100 artists with a song on ONUS. Each has a number, given once, in the order their first songs came in."],
  ["Album", "Songs of yours in the order you choose, with one cover and a few words. Make one on your own profile."],
  ["Press kit", "One page about you as an artist: a line, a short text, your best songs and your links. Share the link, or print it."],
  ["Two versions", <>Two takes of one song, side by side with no names. Listeners hear both and pick one, and you see which one they like. <Link to="/versions" className="link">Open Two versions</Link></>],
  ["First play", <>A new song's very first time on ONUS Radio, at the hour you pick. <Link to="/radio-hours" className="link">Book the radio</Link></>],
  ["Your hour", "An hour of ONUS Radio filled with songs you choose, yours or anyone's. One hour every two weeks for each artist."],
  ["Song battle", <>Two songs play back to back at 8 in the evening, station time, and listeners vote for one of them for a day. <Link to="/battles" className="link">See the battles</Link></>],
  ["Release planner", "Steps counted back from the day your song comes out. Only you see your plans."],
  ["Dedication", <>A song on the radio for someone, with your words on the screen. The people who run the radio read it first. <Link to="/shoutouts" className="link">Call the station</Link></>],
  ["Listening party", <>Everyone in it hears the same song at the same moment and can chat. <Link to="/parties" className="link">See the parties</Link></>],
  ["Crew", <>A small group of artists with a chart of its own. <Link to="/crews" className="link">See the crews</Link></>],
  ["City scene", "The top songs of one city. It opens when three artists there have named it as theirs."],
  ["Mentor", <>An artist who offers to answer questions about one or two things they know well. <Link to="/mentors" className="link">Find a mentor</Link></>],
  ["Mood radio", <>Songs that fit how you feel or what you are doing, picked by how they sound. <Link to="/mood" className="link">Pick a mood</Link></>],
  ["Smooth blends", "Each song runs into the next one, on the beat where the two keep the same time. The switch is on the Mood radio page."],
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
      downloaded from Suno with a paid plan, and a host says a line between songs. Press Tune in to listen. <Link to="/radio" className="link">Open the radio</Link>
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
  ["Hosts", "Each channel has its own host who talks between songs, and a second one adds a word now and then. All of them are AI voices. Turn Hosts off to just read the lines on screen."],
  [
    "Player for other websites",
    <>
      A small ONUS player for your own site or blog. Press Put this on a website on a song or on the radio page and copy the code. A song plays there only when its artist
      turned on Let my songs play on other websites in <Link to="/settings#other-websites" className="link">Settings</Link>.
    </>,
  ],
  ["Me too", "A button on a happy accident. Press it if you heard the same surprise. The vault shows the ones with the most me too votes first."],
  ["Case", "A Prompt Detective game: a song whose style prompt is hidden. Players guess the style tags and get one point for each real tag they match."],
  ["Reveal", "The moment a case ends. Guessing stops, and everyone can see the real prompt and the top detectives."],
  ["Sealed song", <>A song given as a gift on a private page that only its link opens. Seal a song you made from the song page, a delivered request or <Link to="/seals" className="link">Sealed songs</Link>. Anyone who has the link can open it, so send it only to the person it is for.</>],
  ["Unlock date", "The day a sealed song opens. Before then the page only shows the date and a countdown. Keep the song unlisted on Suno until that day."],
  ["Unwrap", "Opening a sealed song in three steps, one button each: the title and a message, then one line from the song, then the song itself. Show everything now skips the steps."],
  ["Back a request", "Show an artist that people want a song made. A backer can say they will stream it when it is out, share it, or both. Backing is free, and you can change it or stop while backing is open."],
  ["Backers goal", "How many backers the requester hopes for. It is optional and only shows how much interest there is."],
  ["Memory", "One memory or line you add when you back a request. Only the requester and the artist see it, and the artist may use it in the song."],
  ["Made with", "The credit on a finished request song. It names everyone who backed it."],
  ["Points", "An ONUS-only score for filling requests. They are not money and not Suno credits, and they can't be bought, sold or traded."],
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
              ONUS is a free 24/7 radio and a home for people who make music with AI tools like Suno, Treblo, Google Flow Music and Eleven Music. You can send
              your songs to the radio, share songs, follow musicians, talk in the forum, find people to make music with, and post song requests for artists
              to fill. ONUS is independent and not part of any music tool.
            </p>
          </Section>

          <Section id="requests" title="Asking for a song">
            <p>This is called a request. It goes on the request board, and it takes four steps:</p>
            <ol className="steps mt-2">
              <li>
                <strong className="text-fg">Post a request.</strong> Say what the song is for, the mood and when you would like it.{" "}
                <Link to="/requests/new" className="link">
                  Request a song
                </Link>
              </li>
              <li>
                <strong className="text-fg">Read the claims.</strong> Artists who want to make it claim the request with a short note and often a sample. You get a
                notification for each one.
              </li>
              <li>
                <strong className="text-fg">Accept one claim.</strong> The artist you pick makes the song. You can message them at any time.
              </li>
              <li>
                <strong className="text-fg">Listen and approve.</strong> When they deliver, listen on the request page. Approve it if it is right, or ask
                for changes.
              </li>
            </ol>
            <p className="mt-3">Each request page shows a progress bar with the step you are on and what happens next.</p>
            <h3 className="mt-6 text-base font-semibold text-fg">Backing a request</h3>
            <p className="mt-2">
              The requester can open backing so friends and fans can show they want the song. Backers say they will stream it when it is out, share it, or
              both, and can add one memory or line for the artist. Backing is free. Nobody pays anything and no Suno credits change hands. The requester can
              set a backers goal if they like.
            </p>
            <h3 className="mt-6 text-base font-semibold text-fg">Points for filling requests</h3>
            <p className="mt-2">
              When an artist delivers a request, they earn 10 points, plus 2 for each backer (up to 60 more). Points show on their profile and on the request.
              Points are an ONUS-only score. They are not money and not Suno credits, and they can't be bought, sold or traded.
            </p>
            <h3 className="mt-6 text-base font-semibold text-fg">Who owns the song</h3>
            <p className="mt-2">
              Songs made from a request are for listening and sharing. They belong to the artist who made them. The requester can't use a song to make money
              unless the artist is on a paid Suno plan and agrees in writing.
            </p>
          </Section>

          <Section id="pitches" title="Filling requests for others">
            <ol className="steps">
              <li>
                Look through the{" "}
                <Link to="/requests" className="link">
                  request board
                </Link>{" "}
                and open one you like.
              </li>
              <li>Claim it: write a short note on how you would make it, and add a Suno song link to similar work if you have one.</li>
              <li>If the requester accepts your claim, make the song on Suno.</li>
              <li>Paste the song's Suno link in the Deliver form on the request. You can send a new version if they ask for changes.</li>
            </ol>
            <p className="mt-3">You can withdraw a claim until the requester picks someone. Nobody pays you for a request, and you never send anyone Suno credits.</p>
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
              Replies to a collab post do not count on their own, because nobody accepts them. Private things, like claims and sealed songs, never show.{" "}
              <Link to="/explore?tab=musicians&open=collabs" className="link">
                Find people open to collabs
              </Link>
            </p>
          </Section>

          <Section id="songs" title="Sharing your songs">
            <p>
              Everything goes in one box on the{" "}
              <Link to="/songs/new" className="link">
                Add songs
              </Link>{" "}
              page. Choose the files you downloaded from Suno, as many as you like, or the ZIP from Suno's Download All. ONUS reads each song's title, Suno link, cover and lyrics from the file on your own device, so there is nothing to type. Pick the AI label that fits, and press Add. Which label fits is your call.
            </p>
            <ul className="mt-3">
              <li>Songs with a file can play on ONUS Radio and in the app. You can add 20 files a day.</li>
              <li>No file? Paste the Suno links instead, one or a whole list, and type each title. Those songs play in Suno's own player.</li>
              <li>
                {canShareIn()
                  ? "Share from the Suno app: press Share on a song and pick ONUS, and it opens in the box."
                  : inPhoneApp()
                    ? "From the Suno app: press Share on a song, choose Copy link, and paste it in the box."
                    : "Share from the Suno app: press Share on a song and pick ONUS, and it opens in the box. This works in the newest ONUS app, and with ONUS added to an Android home screen from Chrome. On an iPhone, choose Copy link in Suno and paste it."}
              </li>
              <li>The first time you add files, ONUS asks which Suno plan you downloaded them on and whether the songs are yours. You can have it use the same answers every time.</li>
              <li>Pick a genre when a song is up. Without one, it only plays on the main channel.</li>
            </ul>
            <p className="mt-3">
              Made a song with Treblo, Google Flow Music, Eleven Music, Udio or another tool, or made it yourself?{" "}
              <Link to="/songs/new?tool=treblo" className="link">
                Use the full form
              </Link>{" "}
              and pick the tool first. Those songs play from the audio file you add. Udio songs are links: they open on udio.com and don't play on ONUS Radio.
            </p>
          </Section>

          <Section id="drafts" title="If you get interrupted">
            <ul>
              <li>When you are signed in, the forms for requests, claims, songs, collabs, forum topics, posts, replies, messages, recipes, relays, family links, lineups, cases and guesses, happy accidents, sealed songs, song reviews and backing keep a draft as you type.</li>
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
