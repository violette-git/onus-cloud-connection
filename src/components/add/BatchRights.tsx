/**
 * The rights questions for a batch of files: one line when the person's standing answers cover them, or else the same
 * four questions the song page asks, once for them all. Nothing is ever ticked for anyone.
 */
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { SUNO_PLANS, planLabel, proLabel, type ProGroup, type StandingRights, type SunoPlan } from "../../lib/features/songFile";
import { formatDate } from "../../lib/format";
import { ChoicePicker, LICENSE_MISSING_PLURAL, PRO_MISSING, RightsCheck, StreamPermission } from "../SongFile";
import { STANDING_RIGHTS_ANCHOR } from "../StandingRights";
import { Tick } from "./AddRow";

export interface RightsAnswers {
  plan: SunoPlan | "free" | null;
  mine: boolean;
  license: boolean;
  pro: ProGroup | null;
  /** Also use these answers for every file added later. */
  always: boolean;
}
export const NO_ANSWERS: RightsAnswers = { plan: null, mine: false, license: false, pro: null, always: false };
export type RightsErrors = Partial<Record<"plan" | "mine" | "license" | "pro", string>>;

export function rightsMissing(a: RightsAnswers): RightsErrors {
  const e: RightsErrors = {};
  if (a.plan === "free") return e;
  if (!a.plan) e.plan = "Pick the Suno plan you downloaded these files on.";
  if (!a.mine) e.mine = "Tick the box to confirm these songs are yours to share.";
  if (!a.license) e.license = LICENSE_MISSING_PLURAL;
  if (!a.pro) e.pro = PRO_MISSING;
  return e;
}

const PLANS = [...SUNO_PLANS, { value: "free" as const, label: "Free" }];

export function StandingLine({ standing }: { standing: StandingRights }) {
  return (
    <p className="flex items-start gap-2 text-sm text-fg-soft">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <span>
        Rights: covered by your answers from {formatDate(standing.declared_at)} ({planLabel(standing.plan)}, rights group {proLabel(standing.pro_group)}).{" "}
        <Link to={`/settings#${STANDING_RIGHTS_ANCHOR}`} className="link whitespace-nowrap font-semibold">
          Change it
        </Link>
      </span>
    </p>
  );
}

export function BatchRights({ value, onChange, errors }: { value: RightsAnswers; onChange: (next: RightsAnswers) => void; errors: RightsErrors }) {
  const set = (c: Partial<RightsAnswers>) => onChange({ ...value, ...c });
  const free = value.plan === "free";
  return (
    <div className="flex flex-col gap-5">
      <ChoicePicker legend="Which Suno plan did you download these files on?" options={PLANS} value={value.plan} onChange={(plan) => set({ plan })} error={errors.plan} />
      {free ? (
        <p className="text-sm text-fg-soft" role="status">
          Files from Suno's free plan are for your own use only, so ONUS can't play them. The songs still go on your page as links, and people hear them in Suno's own player.
        </p>
      ) : (
        <>
          <RightsCheck plural checked={value.mine} onChange={(mine) => set({ mine })} error={errors.mine} />
          <StreamPermission
            plural
            checked={value.license}
            onChecked={(license) => set({ license })}
            checkError={errors.license}
            pro={value.pro}
            onPro={(pro) => set({ pro })}
            proError={errors.pro}
          />
          <div className="border-t border-ink-600 pt-2">
            <Tick checked={value.always} onChange={(always) => set({ always })}>
              Use these answers for every file I add from now on
            </Tick>
          </div>
        </>
      )}
    </div>
  );
}
