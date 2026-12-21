import { Prose } from "../components/Prose";

export default function TermsPage() {
  return (
    <Prose title="Terms" updated="December 21, 2026">
      <section>
        <h2>What ONUS is</h2>
        <p>
          ONUS is a community where people request custom songs from AI music creators and where creators find collaborators. ONUS is independent and is not
          affiliated with Suno.
        </p>
      </section>
      <section>
        <h2>Your account</h2>
        <ul>
          <li>Keep your login details safe. You are responsible for what happens on your account.</li>
          <li>Use a handle and profile that do not pretend to be someone else.</li>
        </ul>
      </section>
      <section>
        <h2>Songs and requests</h2>
        <ul>
          <li>Requests, claims and backing on ONUS involve no payment, no song tokens and no Suno credits. Nobody pays or is paid to fill a request.</li>
          <li>Songs made from a request are for listening and sharing. They belong to the artist who made them. The requester can't use a song to make money unless the artist is on a paid Suno plan and agrees in writing.</li>
          <li>Points for filling requests are an ONUS-only score. They are not money and not Suno credits, and they can't be bought, sold or traded.</li>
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
          <li>By sending a song, you let ONUS store the file and play it to anyone listening to the radio until you take it off. You can take it off at any time, and the file is then deleted.</li>
          <li>Songs that listeners report three times go off the air until they are reviewed. We may remove songs that break these terms.</li>
        </ul>
      </section>
      <section>
        <h2>Be decent</h2>
        <ul>
          <li>No harassment, hate, spam, scams or stolen work.</li>
          <li>Use the Report button when something is wrong. We may remove content or accounts that break these terms.</li>
          <li>Chat rooms follow the same community rules, including rooms linked to the ONUS Discord server.</li>
        </ul>
      </section>
      <section>
        <h2>No warranty</h2>
        <p>ONUS is provided as it is. We do our best to keep it running, but we cannot promise it will always be available or error free.</p>
      </section>
    </Prose>
  );
}
