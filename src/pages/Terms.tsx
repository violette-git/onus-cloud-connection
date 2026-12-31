import { Link } from "react-router-dom";
import { Prose } from "../components/Prose";

export default function TermsPage() {
  return (
    <Prose title="Terms" updated="December 31, 2026">
      <section>
        <h2>What ONUS is</h2>
        <p>
          ONUS is a free 24/7 radio and community for people who make music with AI tools. Members share their songs, send them to the radio, find
          collaborators, talk in the chat and forum, and can request songs from each other. ONUS is independent and is not affiliated with Suno or any
          other music tool.
        </p>
      </section>
      <section>
        <h2>Who runs ONUS</h2>
        <p>
          ONUS is run by Spott Ventures LLC, Alabama, USA. Questions about these terms go to{" "}
          <a href="mailto:hello@onus.social" className="link">
            hello@onus.social
          </a>
          .
        </p>
      </section>
      <section>
        <h2>Who can use ONUS</h2>
        <ul>
          <li>You must be at least 13 years old to make an account.</li>
          <li>If you are under 18, you need a parent's or guardian's OK to use ONUS, and they agree to these terms for you.</li>
        </ul>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Keep your login details safe. You are responsible for what happens on your account.</li>
          <li>Use a handle and profile that do not pretend to be someone else.</li>
          <li>
            You can delete your account at any time in{" "}
            <Link to="/settings" className="link">
              Settings
            </Link>
            , under Delete my account. The{" "}
            <Link to="/privacy" className="link">
              Privacy
            </Link>{" "}
            page says what is deleted.
          </li>
        </ul>
      </section>
      <section>
        <h2>Songs and requests</h2>
        <ul>
          <li>Requests, claims and backing on ONUS involve no payment and no Suno credits. Nobody pays or is paid to fill a request.</li>
          <li>Songs made from a request are for listening and sharing. They belong to the artist who made them. The requester can't use a song to make money unless the artist is on a paid Suno plan and agrees in writing.</li>
          <li>ONUS tokens are a thank-you for taking part and only exist on ONUS. They are not money, not crypto and not Suno credits. They have no cash value and can't be bought, sold, sent or traded. ONUS may change what earns them, and can take back tokens earned by cheating.</li>
          <li>Songs are made with AI music tools such as Suno, Treblo, Google Flow Music, Eleven Music and Udio. Each tool's own terms apply to anything made there, including who may use a song and how.</li>
          <li>Only deliver or share songs you have the right to share.</li>
        </ul>
      </section>
      <section>
        <h2>ONUS Radio</h2>
        <ul>
          <li>Send only songs you made and have the right to share: for example, made on a paid Suno plan, or otherwise yours to share. Never send someone else's work.</li>
          <li>
            When you add a song file, you confirm you own the recording and the song, and you give ONUS a free, non-exclusive permission to stream it on ONUS Radio,
            onus.social and the ONUS apps. You can take it back any time by removing the file. You also tell us whether you belong to a songwriters' rights group
            (like BMI, ASCAP, SESAC or GMR). ONUS never pays or charges for streams.
          </li>
          <li>
            Your song files play in the ONUS player on other websites only while Let my songs play on other websites is on in{" "}
            <Link to="/settings#other-websites" className="link">
              Settings
            </Link>
            . It is off until you turn it on. Turning it on gives ONUS a free, non-exclusive permission for that. Turn it off any time and it stops within a minute.
          </li>
          <li>By sending a song, you let ONUS store the file and play it to anyone listening to the radio until you take it off, which you can do at any time. The file stays on the song's page until you press Remove the file there, and is then deleted.</li>
          <li>
            If you offer a song for ONUS Kids, you let ONUS play it and show its words there until you take it off. Say honestly what is in it. A person at ONUS decides whether it plays and for which
            ages, and can take it off at any time. A kids' version of someone else's song needs that artist's yes on ONUS.
          </li>
          <li>Songs that listeners report three times go off the air until they are reviewed. We may remove songs that break these terms.</li>
        </ul>
      </section>
      <section>
        <h2 id="api" className="scroll-mt-24">The ONUS API</h2>
        <p>The API lets other apps look things up on ONUS. It is free, with your own key.</p>
        <ul>
          <li>Keep the key private, and don't make extra accounts or keys to get around the limits.</li>
          <li>Link to the ONUS page of anything you show, and look it up again within 24 hours, so what is gone from ONUS leaves your app too.</li>
          <li>Don't use it to get song files, to contact people in bulk, to copy ONUS as a whole, or to train AI.</li>
          <li>What you look up still belongs to the artists. The API gives you no rights in their songs.</li>
          <li>We may change the limits, switch off a key or switch off the API at any time.</li>
        </ul>
      </section>
      <section>
        <h2>Be decent</h2>
        <p>These rules cover everything people add: songs, lyrics, covers, posts, comments, chat, messages, names and pictures. Don't add:</p>
        <ul>
          <li>
            Anything that sexualizes or endangers a child. We remove it, close the account and report it. See{" "}
            <Link to="/child-safety" className="link">
              Child safety
            </Link>
            .
          </li>
          <li>Pornography, or sexual pictures or videos of anyone. Songs with grown-up lyrics are fine when you mark them explicit.</li>
          <li>Threats, calls for violence, or praise for terror or other violent acts.</li>
          <li>Harassment, bullying, or hate against people for who they are.</li>
          <li>Anything that pushes people toward suicide, self-harm or an eating disorder.</li>
          <li>Offers to buy or sell drugs, weapons or anything else that is illegal.</li>
          <li>Spam, scams, stolen work, other people's private details, or a page that pretends to be someone else.</li>
        </ul>
        <p>
          Press Report on anything that breaks these rules, and Block on a person's page to stop their messages and hide what they post from you. We may remove content or
          close accounts that break these rules. Chat rooms follow them too, including rooms linked to the ONUS Discord server.
        </p>
      </section>
      <section>
        <h2>Copyright</h2>
        <ul>
          <li>Only add songs, covers, lyrics and videos that are yours or that you have the right to share.</li>
          <li>
            If you own a song someone else added to ONUS, follow the steps on the{" "}
            <Link to="/copyright" className="link">
              Copyright
            </Link>{" "}
            page and we will take it down.
          </li>
          <li>We close the accounts of people who add songs that aren't theirs again and again.</li>
        </ul>
      </section>
      <section>
        <h2>No warranty</h2>
        <p>ONUS is provided as it is. We do our best to keep it running, but we cannot promise it will always be available or error free.</p>
      </section>
      <section>
        <h2>Governing law</h2>
        <p>These terms are governed by the laws of the State of Alabama, USA.</p>
      </section>
      <section>
        <h2>Contact</h2>
        <p>
          Email{" "}
          <a href="mailto:hello@onus.social" className="link">
            hello@onus.social
          </a>{" "}
          with any question about ONUS or these terms.
        </p>
      </section>
    </Prose>
  );
}
