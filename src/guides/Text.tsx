import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";

const MARK = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** The guides' small markup: **a button's name** and [words](/path). */
export function GuideText({ t }: { t: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of t.matchAll(MARK)) {
    if (m.index > at) out.push(t.slice(at, m.index));
    if (m[1]) out.push(<strong key={m.index} className="font-semibold text-fg">{m[1]}</strong>);
    else if (m[3]!.startsWith("/")) out.push(<Link key={m.index} to={m[3]!} className="link">{m[2]}</Link>);
    else out.push(<a key={m.index} href={m[3]} className="link" target="_blank" rel="noreferrer">{m[2]}</a>);
    at = m.index + m[0].length;
  }
  out.push(t.slice(at));
  return <Fragment>{out}</Fragment>;
}
