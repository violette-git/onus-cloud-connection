/**
 * The "Suno terms" card on the Settings page (migration 20261221030000_onus_terms_fixes.sql):
 *   a. song files that still need the owner's paid plan confirmation to stay on the radio, and
 *   b. the owner's choice to keep lyrics, styles and covers that ONUS read from Suno before Dec 21 2026.
 * Each part shows only when it applies, and shows what was saved after the click.
 */
import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { formatDate } from "../lib/format";
import { radioKeys } from "../lib/features/radio";
import { confirmAllSongFiles, countUnconfirmedSongFiles, songFileKeys, type SunoPlan } from "../lib/features/songFile";
import { FormError, focusFirstInvalid } from "./Field";
import { PlanPicker, RightsCheck } from "./SongFile";
import { useToast } from "./Toast";
import { Button } from "./ui";

const importKey = (uid: string) => ["suno-import", uid] as const;

/** Whether the owner still has a choice to make about data ONUS read from Suno before Dec 21 2026. */
async function fetchImportState(uid: string): Promise<{ keptAt: string | null; hasImported: boolean }> {
  const prof = await supabase.from("profiles").select("suno_import_kept_at").eq("id", uid).maybeSingle();
  if (prof.error) throw prof.error;
  const keptAt = (prof.data as { suno_import_kept_at?: string | null } | null)?.suno_import_kept_at ?? null;
  const songs = await supabase.from("songs").select("id, cover_from_suno, style").eq("owner_id", uid).limit(500);
  if (songs.error) throw songs.error;
  const list = (songs.data ?? []) as Array<{ id: string; cover_from_suno?: boolean | null; style?: string | null }>;
  let hasImported = list.some((s) => s.cover_from_suno === true || Boolean(s.style?.trim()));
  if (!hasImported && list.length) {
    const ly = await supabase
      .from("song_lyrics")
      .select("song_id")
      .in(
        "song_id",
        list.map((s) => s.id),
      )
      .neq("lyrics", "")
      .limit(1);
    if (ly.error) throw ly.error;
    hasImported = (ly.data ?? []).length > 0;
  }
  return { keptAt, hasImported };
}

export function SunoTermsCard({ uid }: { uid: string }) {
  const files = useQuery({ queryKey: [...songFileKeys.unconfirmed, uid], queryFn: () => countUnconfirmedSongFiles(uid), staleTime: 30_000 });
  const imported = useQuery({ queryKey: importKey(uid), queryFn: () => fetchImportState(uid), staleTime: 60_000 });
  const [confirmedCount, setConfirmedCount] = useState<number | null>(null);

  const needFiles = (files.data?.count ?? 0) > 0 || confirmedCount !== null;
  const needImport = Boolean(imported.data && (imported.data.hasImported || imported.data.keptAt));
  if (!needFiles && !needImport) return null;

  return (
    <section className="card mt-8 space-y-8 p-6 sm:p-8" aria-labelledby="suno-terms-h">
      <div>
        <h2 id="suno-terms-h" className="text-lg font-[750]">
          Suno terms
        </h2>
        <p className="mt-1 text-sm text-fg-muted">A couple of things ONUS needs from you so your songs follow Suno's rules. ONUS isn't affiliated with Suno.</p>
      </div>
      {needFiles ? (
        <ConfirmAllFiles count={files.data?.count ?? 0} graceUntil={files.data?.graceUntil ?? null} confirmed={confirmedCount} onConfirmed={setConfirmedCount} />
      ) : null}
      {needImport && imported.data ? <KeepImported uid={uid} keptAt={imported.data.keptAt} /> : null}
    </section>
  );
}

function ConfirmAllFiles({
  count,
  graceUntil,
  confirmed,
  onConfirmed,
}: {
  count: number;
  graceUntil: string | null;
  confirmed: number | null;
  onConfirmed: (n: number) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [rights, setRights] = useState(false);
  const [plan, setPlan] = useState<SunoPlan | null>(null);
  const [rightsError, setRightsError] = useState<string | undefined>();
  const [planError, setPlanError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (confirmed !== null && count === 0) {
    return (
      <p className="flex items-start gap-2 text-sm text-success" role="status">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Saved. {confirmed === 1 ? "1 song file is" : `${confirmed} song files are`} confirmed and stay on the radio.
        </span>
      </p>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rights) setRightsError("Tick the box to confirm these are your own songs and paid plan downloads.");
    if (!plan) setPlanError("Pick the paid Suno plan you downloaded these files on.");
    if (!rights || !plan) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setBusy(true);
    try {
      const n = await confirmAllSongFiles(plan);
      onConfirmed(n);
      toast.success("Confirmed. Your song files stay on the radio.");
      await Promise.all([qc.invalidateQueries({ queryKey: songFileKeys.all }), qc.invalidateQueries({ queryKey: radioKeys.all })]);
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold text-fg">
          {count === 1 ? "1 song file needs" : `${count} song files need`} your confirmation to stay on the radio after {graceUntil ? formatDate(graceUntil) : "Jan 4"}
        </h3>
        <p className="mt-1 text-sm text-fg-muted">
          Until you confirm, {count === 1 ? "it stops" : "they stop"} playing on ONUS Radio and in the car app once the grace period ends. Only confirm files that are
          really paid plan downloads of your own songs.
        </p>
      </div>
      <RightsCheck
        plural={count !== 1}
        checked={rights}
        onChange={(v) => {
          setRights(v);
          if (v) setRightsError(undefined);
        }}
        error={rightsError}
      />
      <PlanPicker
        plural={count !== 1}
        value={plan}
        onChange={(v) => {
          setPlan(v);
          setPlanError(undefined);
        }}
        error={planError}
      />
      <FormError message={error} />
      <div>
        <Button type="submit" loading={busy}>
          Confirm all
        </Button>
      </div>
    </form>
  );
}

function KeepImported({ uid, keptAt }: { uid: string; keptAt: string | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keep = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await supabase.rpc("suno_import_keep");
      if (res.error) throw res.error;
      const at = typeof res.data === "string" ? res.data : new Date().toISOString();
      qc.setQueryData(importKey(uid), (old: { keptAt: string | null; hasImported: boolean } | undefined) => ({ hasImported: old?.hasImported ?? true, keptAt: at }));
      toast.success("Saved. Your lyrics, styles and covers stay as they are.");
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 border-t border-ink-600 pt-6 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-base font-semibold text-fg">Lyrics, styles and covers on your songs</h3>
        <p className="mt-1 text-sm text-fg-muted">
          Before Dec 21, ONUS read lyrics, styles and covers for your songs from Suno. ONUS doesn't do that anymore. Keep what's there if these are your own songs,
          or edit any song to change it.
        </p>
      </div>
      {keptAt ? (
        <p className="flex items-start gap-2 text-sm text-success" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Saved on {formatDate(keptAt)}: you're keeping them. You can still edit any song to change it.</span>
        </p>
      ) : (
        <>
          <FormError message={error} />
          <div>
            <Button variant="secondary" onClick={() => void keep()} loading={busy}>
              Keep them
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
