import { Prose } from "../components/Prose";

export default function TermsPage() {
  return (
    <Prose title="Terms" updated="December 17, 2026">
      <section>
        <h2>What ONUS is</h2>
        <p>
          ONUS is a community where people request custom songs from Suno creators and where creators find collaborators. ONUS is independent and is not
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
        <h2>Songs, pitches and song tokens</h2>
        <ul>
          <li>Token budgets, and the song tokens a creator asks for in a pitch, are counts that the requester and the creator agree on. ONUS only records how many; the tokens themselves stay on Suno.</li>
          <li>Songs are created and hosted on Suno. Suno's own terms apply to anything made there, including who may use a song and how.</li>
          <li>Only deliver or share songs you have the right to share.</li>
        </ul>
      </section>
      <section>
        <h2>Be decent</h2>
        <ul>
          <li>No harassment, hate, spam, scams or stolen work.</li>
          <li>Use the Report button when something is wrong. We may remove content or accounts that break these terms.</li>
        </ul>
      </section>
      <section>
        <h2>No warranty</h2>
        <p>ONUS is provided as it is. We do our best to keep it running, but we cannot promise it will always be available or error free.</p>
      </section>
    </Prose>
  );
}
