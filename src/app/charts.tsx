/** The row of charts on top of Trending, and the Second look songs on Listen and Explore. */
import { useEffect, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useChart, useChartsMenu } from "../hooks/useDiscovery";
import { useOverflowFade } from "../hooks/useOverflowFade";
import { CHART_CHIPS, SECOND_LOOK, SECOND_LOOK_LINE, chartChoices, type ChartKind } from "../lib/charts";
import { Note, Section, SongRows } from "./parts";

type Choice = { key: string; label: string };
export interface ChartPick {
  kind: "top" | ChartKind;
  of: string;
  label: string;
  chips: typeof CHART_CHIPS;
  choices: Choice[];
  ready: boolean;
  go: (chart: string, of?: string) => void;
}

/** Which chart the address asks for: ?tab=trending&chart=genre&of=heavy. */
export function useChartPick(): ChartPick {
  const [params, setParams] = useSearchParams();
  const menu = useChartsMenu();
  const chips = CHART_CHIPS.filter((c) => (c.key === "genre" || c.key === "month" || c.key === "week" ? chartChoices(c.key, menu.data).length > 0 : true));
  const kind = chips.find((c) => c.key === params.get("chart"))?.key ?? "top";
  const choices = chartChoices(kind, menu.data);
  const of = choices.find((c) => c.key === params.get("of")) ?? choices[0];
  return {
    kind,
    of: of?.key ?? "",
    label: of?.label ?? "",
    chips,
    choices,
    ready: !menu.isError,
    go: (chart, next) => setParams({ tab: "trending", ...(chart === "top" ? {} : { chart }), ...(next ? { of: next } : {}) }, { replace: true }),
  };
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  const { ref, fadeClass } = useOverflowFade<HTMLDivElement>();
  // The chosen one is in sight when the row opens, also from a link.
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [ref]);
  return (
    <div ref={ref} role="group" aria-label={label} className={`oa-chips oa-chips-row no-scrollbar ${fadeClass}`}>
      {children}
    </div>
  );
}

export function ChartPicker({ pick }: { pick: ChartPick }) {
  if (!pick.ready) return null; // an older database: the Top 100 alone
  const chip = (c: Choice, on: boolean, go: () => void) => (
    <button key={c.key} type="button" className="oa-chip" aria-pressed={on} onClick={go}>
      {c.label}
    </button>
  );
  return (
    <div className="pb-2">
      <Chips label="Charts">{pick.chips.map((c) => chip(c, c.key === pick.kind, () => pick.go(c.key)))}</Chips>
      {pick.choices.length > 0 && <Chips label="Which one">{pick.choices.map((c) => chip(c, c.key === pick.of, () => pick.go(pick.kind, c.key)))}</Chips>}
    </div>
  );
}

/** Songs few people have heard, new ones every day. Nothing shows until there are enough of them. */
export function SecondLookSection() {
  const q = useChart("second_look", "", { limit: 12 });
  const songs = q.data?.next ?? [];
  if (songs.length < 4) return null;
  return (
    <Section title={SECOND_LOOK}>
      <Note>{SECOND_LOOK_LINE}</Note>
      <SongRows songs={songs.slice(0, 6)} from={SECOND_LOOK} />
    </Section>
  );
}
