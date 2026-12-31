import { Link } from "react-router-dom";
import { useAdsOn } from "../lib/features/paidSpot";
import { Prose } from "../components/Prose";

export default function PrivacyPage() {
  const ads = useAdsOn();
  return (
    <Prose title="Privacy" updated="December 31, 2026">
      <section>
        <h2>Who we are</h2>
        <p>
          ONUS is run by Spott Ventures LLC, Alabama, USA. For any privacy question, email{" "}
          <a href="mailto:hello@onus.social" className="link">
            hello@onus.social
          </a>
          . ONUS accounts are for people 13 and older, and people under 18 need a parent's or guardian's OK. ONUS Kids, for younger children, has no accounts and its own part below.
        </p>
      </section>
      <section>
        <h2>What we store</h2>
        <ul>
          <li>Your email address and a secure hash of your password, used only to sign you in.</li>
          <li>
            If you sign in with an account from another service (Google, GitHub, Facebook, Discord or Apple): your email address, your id there, and the name and
            picture link that service sends. ONUS uses them to sign you in, never shows them on your page, and never sees your password there or posts for you.
          </li>
          <li>Your public profile: handle, display name, bio, Suno handle, genres and skills.</li>
          <li>
            The profile picture and banner you add. They are public. ONUS keeps only the part you crop, made smaller, without hidden details such as where or when
            the photo was taken. Changing or removing one deletes the old file.
          </li>
          <li>What you post: requests, pitches, deliveries, collab posts, replies and messages.</li>
          <li>Reports you send, so we can review them.</li>
          <li>
            If you join the Android app test, the Google email you give us for it. Only you and ONUS admins can see it, and we add it to the tester list at Google Play so
            Google can let you in. Take it off in Settings or delete your account, and we take it off Google's list and delete it.
          </li>
          <li>
            What earned you ONUS tokens, and when. Everyone can see your total. The list is only for you and for the moderators who keep it fair. To keep it fair,
            ONUS also remembers when two accounts were used in the same browser, and never shows that to other members.
          </li>
          <li>Who you block. ONUS never shows that list to other members, and the person gets no notice.</li>
        </ul>
      </section>
      <section>
        <h2>Who can see it</h2>
        <ul>
          <li>Profiles, requests, deliveries, collab posts and replies are public.</li>
          <li>A pitch is visible only to the person who sent it and the person who posted the request.</li>
          <li>Messages, and the songs you send in them, are visible only to the two people in the conversation. What is said in a group is visible only to the people in it. If someone in the group reports a message, the ONUS team sees that message.</li>
          <li>
            In private messages and groups, people can see when you read what they wrote, and you can see when they read yours. Settings has a switch that turns both off. While it is off, ONUS
            keeps when you read a conversation only for your own unread count.
          </li>
          <li>
            When you delete a private message, its words are erased and a note that you deleted one stays. When you delete a group message, or change one in a group, a chat room or a listening
            party, ONUS keeps the old words out of sight for about 30 days, and longer only if someone reported the message. Only moderators can see them, and only on a report.
          </li>
          <li>A comment that tags you links to your page for everyone who can read it. You can take the tag off, and Settings has who may tag you or send you songs.</li>
          <li>People who follow you see your new songs, posts, reposts, playlists and likes in their feed. Settings has a switch that keeps your likes out of it.</li>
          <li>The parts of ONUS you switched off under What I use ONUS for. Only you see that list, and it only changes your own menus.</li>
          <li>A playlist you build with others shows your name on it and next to the songs you added.</li>
        </ul>
      </section>
      <section>
        <h2>Companies that run ONUS for us</h2>
        <p>These companies store or carry your data for ONUS. They may use it only to do that job.</p>
        <ul>
          <li>Supabase keeps accounts, profiles, posts, messages and everything else you type.</li>
          <li>Cloudflare delivers the website and the app's screens, and stores song files, profile pictures and banners.</li>
        </ul>
        <p>Everything between your device and ONUS travels over an encrypted connection.</p>
      </section>
      <section>
        <h2>Players from other services</h2>
        <p>
          Some songs and videos play in the player of the service they come from, such as Suno, YouTube, Vimeo, Spotify, Apple Music, SoundCloud, Audiomack, Tidal, Deezer or
          Instagram. When that player loads, the service gets the request from your device, including your internet address, under its own privacy policy.
        </p>
      </section>
      <section>
        <h2>The phone app</h2>
        <p>
          The Android app keeps your sign-in in its own storage on your phone, where other apps can't read it. It asks for permission to send notifications, so its player controls can
          show. It asks for the microphone only when you press Record for a voice message, and never for your location, contacts or camera. When you add a picture, the phone's own photo picker opens and the app gets only the photo you choose. Settings has the same choices as the website.
        </p>
        <p>
          Notifications on your phone while ONUS is closed are off until you turn them on in Settings. They then travel through Google's Firebase service, which gets an id for your
          phone and the alert: a name and what happened, never what a message says. Turning them off or signing out removes that id from ONUS.
        </p>
      </section>
      <section>
        <h2 id="kids" className="scroll-mt-24">ONUS Kids</h2>
        <p>
          ONUS Kids, at onus.social/kids, is a player for children that a parent sets up. It has no accounts, no messages, no comments and no ads, and a person at ONUS listens to every song
          before it plays there.
        </p>
        <ul>
          <li>It never asks for a child's name, birthday, email, voice, photo or location, and ONUS doesn't count or follow what a child plays.</li>
          <li>The age group, the topics, the hidden songs, the sleep timer and the parent's code stay on your own device. ONUS never gets them. Clearing the page's data deletes them.</li>
          <li>Like any website, it sends your device's internet address with each request. It goes only to ONUS and the two companies that run it, Cloudflare and Supabase, to deliver the page and the songs.</li>
          <li>If you report a song there, ONUS gets the song and the reason, and nothing about you or your child.</li>
        </ul>
        <p>
          Questions about a child's privacy? Write to{" "}
          <a href="mailto:hello@onus.social" className="link">
            hello@onus.social
          </a>
          .
        </p>
      </section>
      <section>
        <h2>Suno</h2>
        <p>
          When you play a song, the player is loaded from Suno, so Suno receives that request under its own privacy policy. ONUS isn't affiliated with Suno.
        </p>
        <p>Here is what ONUS stores about your songs, whichever tool you made them with:</p>
        <ul>
          <li>Links to your songs on suno.com or on the site of the tool you used.</li>
          <li>
            When you paste a short Suno link (suno.com/s/...), ONUS asks Suno which song it leads to and saves the full link. Suno gets only the short link, from
            ONUS, and nothing about you.
          </li>
          <li>
            For songs made with Suno, ONUS asks Suno's free public content check whether your song file came from Suno, by sending Suno the file's public ONUS
            link. The answer shows on the song page.
          </li>
          <li>
            Song files you upload yourself, with your confirmation that each one is your own song, downloaded from Suno with a paid plan download, and which plan it
            was.
          </li>
          <li>
            Your permission for each song file you add: a free, non-exclusive permission for ONUS to stream it on ONUS Radio, onus.social and the ONUS apps, which
            you can take back by removing the file, and whether you belong to a songwriters' rights group (like BMI or ASCAP), and which one.
          </li>
          <li>
            When you add a song file, ONUS reads the details written inside it: the title, the Suno link, the Suno name, the lyrics and the small cover. The lyrics
            go on your song only if you leave their switch on.
          </li>
          <li>
            ONUS keeps the Suno names you confirm as yours, to check that songs belong to the person adding them. Other members can't see them. If a file names
            someone else, it may wait until an ONUS owner looks at it, and ONUS keeps the name and link from that file with the check.
          </li>
          <li>The cover from your file, or one you add, is stored by ONUS and is public. You can take it off.</li>
          <li>Lyrics, style words and covers saved on your songs. The ONUS Radio hosts only read your lyrics if you say you wrote them and opt in.</li>
        </ul>
        <p>You can change the lyrics, style and cover on any of your songs.</p>
      </section>
      <section>
        <h2>Weather takes</h2>
        <p>
          Some songs cue a different take for the weather where you are, but only after you press Match my weather. Your location, rounded to about 10 km,
          or the city you type, goes straight from your browser to Open-Meteo, a free weather service, under its own privacy policy. ONUS never receives or
          stores it. Your choice is kept on your device, and Stop matching weather removes it.
        </p>
      </section>
      <section>
        <h2 id="other-apps" className="scroll-mt-24">Other apps and the ONUS API</h2>
        <p>
          Other apps can look up what anyone can see on ONUS: song titles, descriptions, genres, labels, likes and links, artist names, bios and pages, playlists, and what is on the radio. They never get
          song files, lyrics, emails or messages. To keep your songs, page and playlists out, turn off Let other apps look up my songs in{" "}
          <Link to="/settings#other-apps" className="link">
            Settings
          </Link>
          . It works at once for new look-ups, and the rules ask apps to take out what they already have within 24 hours.
        </p>
        <p>
          If you make a key for the API, ONUS keeps its name, a fingerprint of the key, its last 4 characters, the day it was last used and how many calls it made each day. The daily
          counts are deleted after 90 days. ONUS does not keep what you look up, or your internet address with it.
        </p>
      </section>
      <section>
        <h2>ONUS Radio</h2>
        <p>
          When you send a song to the radio, ONUS stores the audio file you upload, with your account and the song it belongs to, on Cloudflare R2, and plays it to
          anyone who tunes in. Reports on radio songs are private and record who sent them. Taking your song off the radio keeps the file on the song's page. Remove the file, on that page, deletes it. Your volume, Hosts and
          channel choices stay on your device. So does the time you last had each station on: the page sends it along to ask what you missed, and ONUS does not keep it. The
          hosts are AI voices: what they say is made from the public song page (title, artist, genre and lyrics), and nothing about you as a listener goes into it.
        </p>
      </section>
      <section>
        <h2>Chat</h2>
        <p>
          Chat messages are stored on ONUS with your account, and anyone can read the chat rooms. Some rooms are linked to the ONUS Discord server: messages you
          write there are also posted to that Discord channel with your ONUS name and avatar, and messages people write in that Discord channel (their Discord name,
          avatar and words) are copied into ONUS so they show here. Changing or deleting your message does the same on Discord. Emoji you add to messages stay on ONUS. ONUS uses Discord messages only to show the
          conversation, never for anything else, and never asks for your Discord login. Reports on chat messages are private.
        </p>
      </section>
      <section>
        <h2>What ONUS counts</h2>
        <p>To see what people use and fix what breaks, ONUS counts a few things:</p>
        <ul>
          <li>Pages opened (the kind of page, like a song page, not which one), plays of each song, and how many minutes each radio channel is listened to.</li>
          <li>Sign-ups, songs added, song files added, likes, shares and that a search happened (never what you searched for).</li>
          <li>Errors the site runs into, with the kind of page they happened on.</li>
          <li>The site that sent you here (only its name, like google.com), on your first page of a visit.</li>
        </ul>
        <p>
          These counts use a random id kept in your browser. In the ONUS team's views it is never shown next to your name, and they only show totals, never one
          person's listening. Counts and error notes are deleted after 90 days.
        </p>
        <p>
          A dedication you send to the radio shows your handle, the name you typed and your words to everyone while the song plays. A voice message is heard on the radio with
          your handle. Before that, only you and the people who run the radio can see or hear them. The recording is deleted after it has played, and you can take either back at any
          time. Please use first names only, and leave out anything private about someone else.
        </p>
        <p>
          In a listening party, your messages show your handle to everyone signed in there, and they are deleted when the host calls the party off or 30 days after it. A crew, the
          city you type for a city scene and what you offer as a mentor can be seen by everyone, and you can take each back at any time. A question to a mentor is seen by the two of
          you. If you join with someone's invite link, that person sees that you did, and the songs you put up. You can step out of that on the Invite page.
        </p>
        <p>
          Artists see totals for their own songs: how often a song played, on which days, and whether that was on ONUS or on another website. One to four listens only show as "a
          few", and it never says who listened.
        </p>
        <p>
          Trending has its own count. When you are signed in and play a song, hear it out, open it from a shared link or follow its artist from it, ONUS notes the
          song and the day with a code in place of your name. The code is different for every song, so it can't be read as a list of what you listen to, and only
          totals are ever shown. The notes are deleted after 14 days; the totals for each song stay. To keep votes fair, ONUS also uses the counts above to notice
          when several accounts use one browser, and counts them as one person. Nothing about that is shown on the site.
        </p>
        <p>
          When you hear two songs by the same artist, the first one gets one more note of that kind. Your likes, comments and playlists also tell trending which music
          you like, so a like can count a little more or less. If you loved a song before it reached the top 20, your profile shows how many times that happened, never
          which songs.
        </p>
        <p>
          To switch it off, turn off Share anonymous usage counts in Settings, or turn on Do Not Track in your browser. Then this browser sends nothing.
        </p>
        <p>
          The ONUS player on other websites keeps nothing in your browser. It counts a song once when it has played for five seconds, with a random id that is gone when
          the page closes, and sends nothing with Do Not Track on. ONUS does not count or keep which site that was.
        </p>
        <h3 id="listening-history" className="mb-2 mt-6 scroll-mt-24 font-semibold text-fg">
          Your listening history, if you want one
        </h3>
        <p>
          This one does carry your name, so it is off until you turn it on in{" "}
          <Link to="/settings#listening-history" className="link">
            Settings
          </Link>
          . While it is on, ONUS keeps which songs and radio stations you heard and for how many minutes each day, with your account. Only you can see it. It is there for your own
          summary, and for a recap of your year. While it is off, nothing is kept. Delete my history in Settings removes all of it at any time.
        </p>
      </section>
      <section>
        <h2>Your choices</h2>
        <p>
          You can edit your profile at any time in{" "}
          <Link to="/settings" className="link">
            Settings
          </Link>
          .
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          What you add stays until you delete it or delete your account. Usage counts and error notes are deleted after 90 days.
        </p>
      </section>
      {/* Facebook and other services link here for how to delete an account: keep this id. */}
      <section id="deleting-your-account">
        <h2>Deleting your account</h2>
        <p>
          Go to Settings, scroll to Delete my account and type your handle to confirm. It happens right away and can't be undone. This is deleted:
        </p>
        <ul>
          <li>Your sign-in (email address, password and any connected accounts), profile, handle, picture, banner and settings.</li>
          <li>Your songs, the song files you uploaded (from ONUS Radio and from storage), covers, lyrics and style words, and your confirmed Suno names.</li>
          <li>Your posts, comments, likes, reactions, votes, playlists, follows and messages, and comments others left on your songs and posts.</li>
          <li>Your requests, pitches, deliveries, collab posts, collab rooms and takes, chat messages and challenge entries.</li>
          <li>Your listening history, if you turned it on.</li>
        </ul>
        <p>
          A few things stay: usage counts, which are no longer linked to your account and are deleted after 90 days anyway; reports other people sent about your account,
          kept so moderators have a record; and chat messages already copied to the ONUS Discord server, which stay on Discord. If you can't sign in, email{" "}
          <a href="mailto:hello@onus.social" className="link">
            hello@onus.social
          </a>{" "}
          from the address on your account and we will delete it for you.
        </p>
      </section>
      <section>
        {ads.on ? (
          <>
            <h2>No selling, one paid spot</h2>
            <p>
              We do not sell your data. ONUS can show one small card from a sponsor, always marked Paid ad or Paid link. Everyone sees the same card: it is not picked
              by who you are or what you listen to, ONUS does not count who sees or presses it, and the sponsor gets nothing about you. If you press its link you go to
              the sponsor's own website, where their privacy rules apply. If you hide the card, your device keeps the date it may come back.
            </p>
          </>
        ) : (
          <>
            <h2>No selling{ads.known ? ", no ads" : ""}</h2>
            <p>{ads.known ? "We do not sell your data and we do not run ads." : "We do not sell your data."}</p>
          </>
        )}
      </section>
    </Prose>
  );
}
