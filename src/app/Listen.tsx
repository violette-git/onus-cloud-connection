/** The first screen of the app, and the full player that opens from the small one. */
import { useAuth } from "../auth/AuthProvider";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Play, Plus } from "lucide-react";
import { LogoSideLockup } from "../components/Logo";
import { ChallengeStrip } from "../components/growth/ChallengeHome";
import { AwayNote, WhileAway } from "../components/radio-player/WhileAway";
import { useTrendingSongs } from "../hooks/useDiscovery";
import { SecondLookSection } from "./charts";
import { CHART, HOME_TOP, NEXT_TITLE } from "../lib/trending";
import { RadioFaceView, SongFaceView } from "./Player";
import { BellKey, SongRows, RowsLoading, Section } from "./parts";
import { useSheet } from "./sheets";
import { useSongs } from "./SongPlayer";

type Face = "radio" | "song";
/** The face the listener looked at last, kept while the app is open. */
let lastFace: Face | null = null;
export const listenFace = (): Face | null => lastFace;

function Switch({ face, onChange }: { face: Face; onChange: (f: Face) => void }) {
  return (
    <span className="oa-seg" role="group" aria-label="What to play">
      <button type="button" aria-pressed={face === "radio"} onClick={() => onChange("radio")}>
        Radio
      </button>
      <button type="button" aria-pressed={face === "song"} onClick={() => onChange("song")}>
        Songs
      </button>
    </span>
  );
}

export function ListenPage({ only }: { only?: "radio" }) {
  const s = useSongs();
  const sheet = useSheet();
  const [face, setFaceState] = useState<Face>(() => only ?? lastFace ?? (s.source === "song" && s.song ? "song" : "radio"));
  const setFace = (f: Face) => {
    lastFace = f;
    setFaceState(f);
  };
  lastFace = face;
  const head = (
    <>
      <LogoSideLockup size="sm" sub="Social" />
      <Switch face={face} onChange={setFace} />
      <button type="button" className="oa-tap" onClick={() => sheet.show("make")} aria-label="Add or make something">
        <Plus className="h-7 w-7" aria-hidden />
      </button>
    </>
  );
  return (
    <>
      <h1 className="sr-only">Listen</h1>
      <ChallengeStrip />
      {face === "radio" ? <RadioFaceView head={head} note={<AwayNote />} /> : s.song ? <SongFaceView head={head} song={s.song} /> : <PickFirst head={head} />}
      {face === "radio" && <WhileAway className="oa-away" />}
    </>
  );
}

/** Songs, before anything was picked: something to press, not an empty player. */
function PickFirst({ head }: { head: ReactNode }) {
  const t = useTrendingSongs(HOME_TOP);
  const songs = (t.data?.items ?? []).map((x) => x.song);
  const next = t.data?.next ?? [];
  return (
    <div className="oa-pick pb-6">
      <div className="oa-field oa-head oa-paper">{head}</div>
      <div className="oa-field oa-paper px-4 pb-5 pt-2">
        <p className="oa-big">Pick a song and it starts here</p>
        <p className="mt-2 font-semibold">The rest of the list lines up behind it.</p>
      </div>
      {(songs.length > 0 || t.isLoading) && (
        <Section title={CHART} to="/explore?tab=trending" link="Top 100">
          {t.isLoading ? <RowsLoading /> : <SongRows songs={songs} from={CHART} numbered chart={t.data?.items} />}
        </Section>
      )}
      <SecondLookSection />
      {next.length > 0 && (
        <Section title={NEXT_TITLE} to={songs.length ? undefined : "/explore?tab=trending"}>
          <SongRows songs={next} from={NEXT_TITLE} />
        </Section>
      )}
    </div>
  );
}

/** /player: the full player for whatever plays now, opened from the small player. Back closes it. */
export function PlayerPage() {
  const { user } = useAuth();
  const s = useSongs();
  const navigate = useNavigate();
  const song = s.source === "song" ? s.song : null;
  const close = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/", { replace: true }));
  const head = (
    <>
      <button type="button" className="oa-tap -ml-3" onClick={close} aria-label="Close the player">
        <ChevronDown className="h-7 w-7" aria-hidden />
      </button>
      <b>{song ? "Playing a song" : "On the radio"}</b>
      {user ? <BellKey /> : <span className="w-12" aria-hidden />}
    </>
  );
  return (
    <>
      <h1 className="sr-only">Now playing</h1>
      {song ? <SongFaceView head={head} song={song} /> : <RadioFaceView head={head} />}
    </>
  );
}

/** Big play button for a list page. */
export function PlayAll({ onClick, disabled, children = "Play" }: { onClick: () => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <button type="button" className="oa-btn" onClick={onClick} disabled={disabled}>
      <Play className="h-5 w-5 fill-current" aria-hidden /> {children}
    </button>
  );
}
