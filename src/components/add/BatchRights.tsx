/**
 * The rights questions for a batch of files: one line when the person's standing answers cover them, or else the same
 * four questions the song page asks, once for them all. Files from other tools have their own questions, in their
 * tool's words, and are asked about every time. Nothing is ever ticked for anyone.
 */
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { SUNO_PLANS, planLabel, proLabel, type ProGroup, type StandingRights, type SunoPlan } from "../../lib/features/songFile";
import { filePlanLegend, filePlanMissing, filePlanOptions, radioPreview } from "../../lib/features/songToolRules";
import { formatDate } from "../../lib/format";
import { toolInfo, type ToolId } from "../../lib/tools";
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

/* ------------------------------------------------------------------ files from other tools */

/** The answer that leaves a tool's files behind: a plan whose songs can't be shared. */
export const OTHER_PLAN = "none";

export interface ToolAnswers {
  plans: Partial<Record<ToolId, string>>;
  mine: Partial<Record<ToolId, boolean>>;
  /** Asked once for all of these files, and saved with each one. */
  license: boolean;
  pro: ProGroup | null;
}
export const NO_TOOL_ANSWERS: ToolAnswers = { plans: {}, mine: {}, license: false, pro: null };
/** Keyed "plan:treblo", "mine:treblo", "license" and "pro". */
export type ToolRightsErrors = Record<string, string | undefined>;

export function toolRightsMissing(tools: ToolId[], a: ToolAnswers): ToolRightsErrors {
  const e: ToolRightsErrors = {};
  const sends = tools.filter((t) => a.plans[t] !== OTHER_PLAN);
  for (const t of sends) {
    if (filePlanOptions(t).length && !a.plans[t]) e[`plan:${t}`] = filePlanMissing(t);
    if (!a.mine[t]) e[`mine:${t}`] = "Tick the box to confirm these songs are yours to share.";
  }
  if (sends.length && !a.license) e.license = LICENSE_MISSING_PLURAL;
  if (sends.length && !a.pro) e.pro = PRO_MISSING;
  return e;
}

export const RightsHeading = ({ children }: { children: string }) => <h3 className="text-lg">{children}</h3>;

export function ToolRights({
  tools,
  headings,
  value,
  onChange,
  errors,
}: {
  /** The tools the files were made with, each asked about once. */
  tools: { id: ToolId; heading: string }[];
  /** More than one kind of file is in the list, so each part says which it is about. */
  headings: boolean;
  value: ToolAnswers;
  onChange: (next: ToolAnswers) => void;
  errors: ToolRightsErrors;
}) {
  return (
    <div className="flex flex-col gap-5">
      {tools.map(({ id, heading }) => {
        const plans = filePlanOptions(id);
        // Only where the tool has a plan whose songs can't be shared.
        const all = toolInfo(id).plans.every((p) => p.streamOk) ? plans : [...plans, { value: OTHER_PLAN, label: "Free or another plan" }];
        const stays = value.plans[id] === OTHER_PLAN;
        return (
          <div key={id} className="flex flex-col gap-5">
            {headings ? <RightsHeading>{heading}</RightsHeading> : null}
            {plans.length ? (
              <ChoicePicker legend={filePlanLegend(id, true)} options={all} value={value.plans[id] ?? null} onChange={(plan) => onChange({ ...value, plans: { ...value.plans, [id]: plan } })} error={errors[`plan:${id}`]} />
            ) : null}
            {stays ? (
              <p className="text-sm text-fg-soft" role="status">
                {radioPreview({ tool: id, madePlan: "free" }).text} These songs still go on your page, without their files.
              </p>
            ) : (
              <RightsCheck plural tool={id} checked={Boolean(value.mine[id])} onChange={(mine) => onChange({ ...value, mine: { ...value.mine, [id]: mine } })} error={errors[`mine:${id}`]} />
            )}
          </div>
        );
      })}
      {tools.some((t) => value.plans[t.id] !== OTHER_PLAN) ? (
        <StreamPermission
          plural
          checked={value.license}
          onChecked={(license) => onChange({ ...value, license })}
          checkError={errors.license}
          pro={value.pro}
          onPro={(pro) => onChange({ ...value, pro })}
          proError={errors.pro}
        />
      ) : null}
    </div>
  );
}
