import { Link } from "react-router-dom";
import { Prose } from "../components/Prose";

export const CONTACT_EMAIL = "hello@onus.social";
const NOTICE_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Copyright notice")}`;
const COUNTER_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Copyright counter notice")}`;

export default function CopyrightPage() {
  return (
    <Prose title="Copyright" updated="December 22, 2026">
      <section>
        <h2>Report a song that isn't theirs</h2>
        <p>
          People add their own songs to ONUS. If someone uploaded or linked a song that belongs to you, tell us and we will take it down. For a quick flag, press Report on
          the song's page and tell us it's your song. For a formal copyright notice, email{" "}
          <a href={NOTICE_MAILTO} className="link">
            {CONTACT_EMAIL}
          </a>{" "}
          with the subject "Copyright notice".
        </p>
      </section>
      <section>
        <h2>What to put in your notice</h2>
        <ul>
          <li>Your name, postal address, phone number and email address.</li>
          <li>The work you own: the song or recording, and where it was first published if you can say.</li>
          <li>The ONUS link to each song you want removed (for example onus.social/songs/...), so we can find it.</li>
          <li>A statement that you believe in good faith the use isn't allowed by you, your agent or the law.</li>
          <li>A statement that the information in your notice is accurate and, under penalty of perjury, that you own the rights or are allowed to act for the owner.</li>
          <li>Your signature. Typing your full name at the end of the email is fine.</li>
        </ul>
        <p>Notices that leave out these details may take longer, because we may need to write back and ask.</p>
      </section>
      <section>
        <h2>What ONUS does next</h2>
        <ul>
          <li>We remove the song, or switch off its audio and take it off ONUS Radio, usually within a few days.</li>
          <li>We tell the person who added it what was removed and why, and send them a copy of the notice (with your contact details, as the law expects).</li>
          <li>Accounts that are reported again and again for songs that aren't theirs are closed.</li>
        </ul>
      </section>
      <section>
        <h2>If your song was taken down by mistake</h2>
        <p>
          If you think your song was removed by mistake, or you have the right to share it, you can send a counter notice to{" "}
          <a href={COUNTER_MAILTO} className="link">
            {CONTACT_EMAIL}
          </a>{" "}
          with the subject "Copyright counter notice". Include:
        </p>
        <ul>
          <li>Your name, postal address, phone number and email address.</li>
          <li>The ONUS link of the song that was removed.</li>
          <li>A statement, under penalty of perjury, that you believe in good faith the song was removed by mistake or because it was misidentified.</li>
          <li>A statement that you agree to the jurisdiction of the federal court for your address (or, outside the US, any court where ONUS can be found), and that you will accept service from the person who sent the notice.</li>
          <li>Your signature. Typing your full name is fine.</li>
        </ul>
        <p>
          We pass your counter notice to the person who sent the original notice. If they don't tell us within 10 to 14 business days that they have gone to
          court, we can put the song back.
        </p>
      </section>
      <section>
        <h2>Designated agent</h2>
        {/* OWNER: after registering with the US Copyright Office, replace the next sentence with the agent's name, address, phone, email and registration number. */}
        <p>ONUS's designated copyright agent details will be listed here once our registration with the US Copyright Office is complete.</p>
        <p>
          Until then, send every notice to{" "}
          <a href={NOTICE_MAILTO} className="link">
            {CONTACT_EMAIL}
          </a>
          . ONUS is run by Spott Ventures LLC, Alabama, USA.
        </p>
      </section>
      <section>
        <h2>More</h2>
        <p>
          Read the{" "}
          <Link to="/terms" className="link">
            Terms
          </Link>{" "}
          for the rules on what you can add to ONUS, and the{" "}
          <Link to="/privacy" className="link">
            Privacy
          </Link>{" "}
          page for what ONUS stores.
        </p>
      </section>
    </Prose>
  );
}
