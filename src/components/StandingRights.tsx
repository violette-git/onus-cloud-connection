/**
 * "Rights for all songs I add" on the Settings page (migration 20261221110000_onus_standing_rights.sql).
 *
 * Opt-in: the artist ticks the same boxes the song file forms ask for (their own songs and paid plan
 * downloads, the plan, the streaming permission and their rights group) once, and every song file they
 * add while it is on is confirmed from it. Nothing is ticked for them. Stop turns it off; files already
 * added keep their confirmation, and the history of each declaration is kept.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { friendlyError } from "../lib/errors";
import { formatDate } from "../lib/format";
import {
  fetchStandingRights,
  planLabel,
  proLabel,
  revokeStandingRights,
  setStandingRights,
  standingKeys,
  type ProGroup,
  type SunoPlan,
} from "../lib/features/songFile";
import { FormError, focusFirstInvalid } from "./Field";
import { LICENSE_MISSING_PLURAL, LicenseCheck, PRO_MISSING, PlanPicker, ProPicker, RightsCheck } from "./SongFile";
import { useToast } from "./Toast";
import { Button } from "./ui";

export const STANDING_RIGHTS_ANCHOR = "rights-for-all";

/** The open declaration for this person, or null when it is off. */
export function useStandingRights(uid: string | null | undefined) {
  return useQuery({ queryKey: standingKeys.mine(uid ?? ""), queryFn: () => fetchStandingRights(uid!), enabled: Boolean(uid), staleTime: 30_000 });
}

export function StandingRightsCard({ uid }: { uid: string }) {
  const q = useStandingRights(uid);
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [rights, setRights] = useState(false);
  const [plan, setPlan] = useState<SunoPlan | null>(null);
  const [license, setLicense] = useState(false);
  const [pro, setPro] = useState<ProGroup | null>(null);
  const [errors, setErrors] = useState<{ rights?: string; plan?: string; license?: string; pro?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: standingKeys.mine(uid) });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const next: typeof errors = {};
    if (!rights) next.rights = "Tick the box to confirm every song you add is your own and a paid plan download.";
    if (!plan) next.plan = "Pick the paid Suno plan you download your songs on.";
    if (!license) next.license = LICENSE_MISSING_PLURAL;
    if (!pro) next.pro = PRO_MISSING;
    setErrors(next);
    if (Object.keys(next).length || !plan || !pro) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setBusy(true);
    try {
      await setStandingRights(plan, pro, rights, license);
      toast.success("Saved. Song files you add from now on are covered.");
      setRights(false);
      setLicense(false);
      await refresh();
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setError(null);
    setBusy(true);
    try {
      await revokeStandingRights();
      toast.success("Stopped. You'll tick the boxes for each batch of files again.");
      await refresh();
    } catch (err) {
      setError(friendlyError(err, "ONUS could not stop it just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  // the "Add song files" page links here (/settings#rights-for-all)
  const { hash } = useLocation();
  const loaded = !q.isLoading;
  useEffect(() => {
    if (hash !== `#${STANDING_RIGHTS_ANCHOR}` || !loaded) return;
    const t = window.setTimeout(() => document.getElementById(STANDING_RIGHTS_ANCHOR)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [hash, loaded]);

  const on = q.data ?? null;
  return (
    <section id={STANDING_RIGHTS_ANCHOR} className="card mt-8 scroll-mt-24 space-y-5 p-6 sm:p-8" aria-labelledby="standing-rights-h">
      <div>
        <h2 id="standing-rights-h" className="text-lg font-[750]">
          Rights for all songs I add
        </h2>
        <p className="mt-1 text-sm text-fg-muted">
          Optional. Tick these once instead of for every batch of song files. They cover every Suno song file you add while this is on, and you can stop it any time.
        </p>
      </div>
      {q.isLoading ? (
        <p className="text-sm text-fg-muted">Checking...</p>
      ) : on ? (
        <div className="flex flex-col gap-4">
          <p className="flex items-start gap-2 text-sm text-success" role="status">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              On since {formatDate(on.declared_at)}: {planLabel(on.plan)}, rights group {proLabel(on.pro_group)}.
            </span>
          </p>
          <p className="text-sm text-fg-muted">To change the plan or the rights group, stop it, then turn it on again with the new answers.</p>
          <FormError message={error} />
          <div>
            <Button variant="secondary" onClick={() => void stop()} loading={busy}>
              Stop
            </Button>
          </div>
        </div>
      ) : (
        <form ref={formRef} onSubmit={save} noValidate className="flex flex-col gap-4">
          <RightsCheck
            plural
            checked={rights}
            onChange={(v) => {
              setRights(v);
              if (v) setErrors((x) => ({ ...x, rights: undefined }));
            }}
            error={errors.rights}
          />
          <PlanPicker
            plural
            value={plan}
            onChange={(v) => {
              setPlan(v as SunoPlan);
              setErrors((x) => ({ ...x, plan: undefined }));
            }}
            error={errors.plan}
          />
          <LicenseCheck
            plural
            checked={license}
            onChange={(v) => {
              setLicense(v);
              if (v) setErrors((x) => ({ ...x, license: undefined }));
            }}
            error={errors.license}
          />
          <ProPicker
            value={pro}
            onChange={(v) => {
              setPro(v);
              setErrors((x) => ({ ...x, pro: undefined }));
            }}
            error={errors.pro}
          />
          <FormError message={error} />
          <div>
            <Button type="submit" loading={busy}>
              Save
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
