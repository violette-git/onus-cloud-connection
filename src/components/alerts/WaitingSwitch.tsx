import { Link } from "react-router-dom";
import { useWaiting } from "../../hooks/useWaiting";
import { Count } from "./Count";
import "./alerts.css";

/** Messages and Notifications side by side, on top of both pages, each with what waits in it. */
export function WaitingSwitch({ on }: { on: "messages" | "notes" }) {
  const w = useWaiting();
  const side = (key: "messages" | "notes", to: string, label: string) => (
    <Link to={to} replace aria-current={on === key ? "page" : undefined}>
      {label}
      <Count n={w[key]} />
      {w[key] > 0 && <span className="sr-only">, {w[key]} new</span>}
    </Link>
  );
  return (
    <nav className="al-switch" aria-label="Messages and notifications">
      {side("messages", "/inbox", "Messages")}
      {side("notes", "/notifications", "Notifications")}
    </nav>
  );
}
