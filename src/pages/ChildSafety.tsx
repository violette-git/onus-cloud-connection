import { Link } from "react-router-dom";
import { Prose } from "../components/Prose";
import { CONTACT_EMAIL } from "./Copyright";

const MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Child safety")}`;

/** Google Play asks social apps for a public page like this one. It names the app and the developer as the store does. */
export default function ChildSafetyPage() {
  return (
    <Prose title="Child safety" updated="December 26, 2026">
      <section>
        <h2>Our standards</h2>
        <p>
          ONUS SOCIAL, the website and app run by Spott Ventures LLC, does not allow child sexual abuse and exploitation (CSAE) of any kind. That covers songs, lyrics, covers,
          pictures, videos, links, posts, comments, chat, private messages, names and profiles, whether they were made by a person or with an AI tool.
        </p>
        <p>Nobody may use ONUS to:</p>
        <ul>
          <li>Share, make, ask for or link to sexual content that involves anyone under 18, real or not.</li>
          <li>Sexualize a child, or describe one in a sexual way.</li>
          <li>Groom a child, ask one for pictures, or try to meet or contact one for sexual reasons.</li>
          <li>Threaten a child with private pictures, or trade or exploit a child in any way.</li>
        </ul>
      </section>
      <section>
        <h2>How to report it</h2>
        <ul>
          <li>Press Report on the song, post, comment, chat message or profile. Reports are private.</li>
          <li>
            Or email{" "}
            <a href={MAILTO} className="link">
              {CONTACT_EMAIL}
            </a>{" "}
            with the subject "Child safety". This is also our contact for questions about these standards.
          </li>
          <li>Please don't send the picture or video itself. A link or the person's ONUS handle is enough.</li>
          <li>If a child is in danger right now, call 911 or your local emergency number first.</li>
          <li>
            In the United States you can also report to the National Center for Missing and Exploited Children, at{" "}
            <a href="https://report.cybertip.org" className="link" target="_blank" rel="noreferrer">
              report.cybertip.org
            </a>{" "}
            or 1-800-843-5678.
          </li>
        </ul>
      </section>
      <section>
        <h2>What we do</h2>
        <ul>
          <li>We look at child safety reports before any others.</li>
          <li>We remove content that breaks these standards as soon as we know about it, and close the account.</li>
          <li>We report child sexual abuse material to the National Center for Missing and Exploited Children, and work with the police when the law asks us to.</li>
        </ul>
      </section>
      <section>
        <h2>Young people on ONUS</h2>
        <p>
          You must be at least 13 to make an account, and people under 18 need a parent's or guardian's OK. Anyone can block a person from their profile, which stops private
          messages between them. The full rules are in the{" "}
          <Link to="/terms" className="link">
            Terms
          </Link>
          .
        </p>
      </section>
    </Prose>
  );
}
