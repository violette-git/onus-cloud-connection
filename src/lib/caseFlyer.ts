/**
 * The share flyer for a Prompt Detective case, made only after the case is revealed.
 *
 * Before the reveal there is no flyer at all: this returns null unless the case's status is
 * "revealed" (the server's own flag, not the clock), so the hidden prompt can never reach an
 * image early. The real tags go on the flyer as tape labels only once revealed.
 */
import type { FlyerInput } from "./flyer";
import type { DetectiveCase, DetectiveScore, DetectiveSecret } from "./types";

/** The case's own plate seed: its id. Public, and says nothing about the hidden prompt. */
export function caseSeed(c: Pick<DetectiveCase, "id">): string {
  return c.id;
}

export function caseFlyer(
  c: Pick<DetectiveCase, "id" | "title" | "status" | "guess_count">,
  secret: Pick<DetectiveSecret, "true_tags"> | null | undefined,
  mine: Pick<DetectiveScore, "score" | "total_tags"> | null | undefined,
): Omit<FlyerInput, "url" | "simple"> | null {
  if (c.status !== "revealed") return null;
  const stats = [{ value: String(c.guess_count), label: c.guess_count === 1 ? "detective guessed" : "detectives guessed" }];
  if (mine) stats.push({ value: `${mine.score}/${mine.total_tags}`, label: "my score" });
  return {
    kind: "Prompt Detective",
    title: c.title,
    seed: caseSeed(c),
    plateTitle: c.title,
    stamp: "Case closed",
    tags: secret?.true_tags?.slice(0, 3) ?? null,
    stats,
  };
}
