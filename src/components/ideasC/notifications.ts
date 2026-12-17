/** Notification sentences for Take Lineup, Happy Accident Vault and Prompt Detective. */
import { supabase } from "../../lib/supabase";
import type { AppNotification } from "../../lib/types";

export interface IdeasCTitles {
  lineup: Map<string, string>;
  detectiveCase: Map<string, string>;
}

async function titleMap(table: string, wanted: string[]): Promise<Map<string, string>> {
  if (!wanted.length) return new Map();
  const { data, error } = await supabase.from(table).select("id, title").in("id", wanted);
  if (error) return new Map();
  return new Map(((data ?? []) as Array<{ id: string; title: string }>).map((r) => [r.id, r.title]));
}

/** Best effort: a sentence still reads well without the titles. */
export async function loadIdeasCTitles(list: AppNotification[]): Promise<IdeasCTitles> {
  const ids = (pick: (n: AppNotification) => string | null | undefined) => [...new Set(list.map(pick).filter((x): x is string => Boolean(x)))];
  const [lineup, detectiveCase] = await Promise.all([
    titleMap("lineups", ids((n) => (n.kind === "lineup_closed" ? n.lineup_id : null))),
    titleMap("detective_cases", ids((n) => (n.kind === "case_revealed" ? n.case_id : null))),
  ]);
  return { lineup, detectiveCase };
}

/** Sentence and link for the three kinds this feature set owns, or null for any other kind. */
export function describeIdeasC(
  n: AppNotification,
  titles: IdeasCTitles | undefined,
  songTitle: string | null,
): { text: string; target: string | null; to: string } | null {
  switch (n.kind) {
    case "lineup_closed":
      return {
        text: "picked the keeper in the lineup you voted on",
        target: (n.lineup_id && titles?.lineup.get(n.lineup_id)) || null,
        to: n.lineup_id ? `/lineups/${n.lineup_id}` : "/lineups",
      };
    case "accident_marked":
      return {
        text: "marked a happy accident in your song",
        target: songTitle,
        to: n.song_id ? `/songs/${n.song_id}#happy-accidents` : "/vault",
      };
    case "case_revealed":
      return {
        text: "revealed the answer to the case you guessed on",
        target: (n.case_id && titles?.detectiveCase.get(n.case_id)) || null,
        to: n.case_id ? `/detective/${n.case_id}` : "/detective",
      };
    default:
      return null;
  }
}
