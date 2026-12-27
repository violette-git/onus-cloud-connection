import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Minus, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import type { Profile } from "../lib/types";
import { PICTURE_SIZE, makePicture, openPhoto, removePicture, sendPicture, type OpenPhoto, type PictureKind } from "../lib/features/pictures";
import { MAX_ZOOM, dragBy, looksSoft, placeInFrame, startCrop, zoomTo, type Crop } from "../lib/features/new/crop";
import { friendlyError } from "../lib/errors";
import { Modal } from "./Dialog";
import { Avatar } from "./Avatar";
import { Button, cx } from "./ui";

const WORDS: Record<PictureKind, { title: string; up: string; off: string; remove: string }> = {
  avatar: { title: "Profile picture", up: "Your new picture is up.", off: "Your picture is off.", remove: "Remove picture" },
  banner: { title: "Banner", up: "Your new banner is up.", off: "Your banner is off.", remove: "Remove banner" },
};

type Step = { at: "closed" } | { at: "menu" } | { at: "crop"; photo: OpenPhoto; crop: Crop };

/**
 * Changing your own picture or banner. `change()` opens the phone's or computer's own photo picker, or a small menu when
 * there is already a picture; then the crop screen; Save puts it up at once. Render `editor` somewhere on the page.
 */
export function usePictureEditor(kind: PictureKind, profile: Pick<Profile, "id" | "handle" | "display_name" | "avatar_url" | "banner_url">): { change: () => void; editor: ReactNode } {
  const input = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { refreshProfile } = useAuth();
  const [step, setStep] = useState<Step>({ at: "closed" });
  const [busy, setBusy] = useState<"save" | "remove" | "open" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const working = useRef(false);
  const words = WORDS[kind];
  const now = kind === "avatar" ? profile.avatar_url : profile.banner_url;
  const { width, height } = PICTURE_SIZE[kind];
  const aspect = width / height;

  const photoUrl = step.at === "crop" ? step.photo.url : null;
  useEffect(() => (photoUrl ? () => URL.revokeObjectURL(photoUrl) : undefined), [photoUrl]);

  const pick = () => input.current?.click();
  const close = useCallback(() => {
    if (working.current) return;
    setStep({ at: "closed" });
    setError(null);
  }, []);
  const setCrop = useCallback((next: (c: Crop, p: OpenPhoto) => Crop) => setStep((s) => (s.at === "crop" ? { ...s, crop: next(s.crop, s.photo) } : s)), []);

  const chosen = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSaid("");
    setBusy("open");
    try {
      const photo = await openPhoto(file);
      setStep({ at: "crop", photo, crop: startCrop(photo, aspect) });
    } catch (e) {
      setError(friendlyError(e));
      setStep((s) => (s.at === "closed" ? { at: "menu" } : s));
    }
    setBusy(null);
  };

  const run = async (what: "save" | "remove", job: () => Promise<unknown>, done: string) => {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setError(null);
    try {
      await job();
      await refreshProfile();
      setStep({ at: "closed" });
      setSaid(done); // for screen readers: everyone else sees the picture change, and a message would cover the next Save on a phone
      void queryClient.invalidateQueries(); // the picture sits next to the name in many lists
    } catch (e) {
      setError(friendlyError(e));
    }
    working.current = false;
    setBusy(null);
  };

  const problem = error && (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );

  const editor = (
    <>
      <span role="status" className="sr-only">
        {said}
      </span>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        data-testid={`pick-${kind}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          void chosen(file);
          e.target.value = ""; // so the same photo can be chosen again
        }}
      />
      <Modal open={step.at === "menu"} onClose={close} title={words.title}>
        <div className="space-y-5">
          {now &&
            (kind === "avatar" ? (
              <Avatar profile={profile} size="xl" className="mx-auto !flex" />
            ) : (
              <img src={now} alt="Your banner now" className="aspect-[3] w-full rounded border border-ink-500 object-cover" referrerPolicy="no-referrer" />
            ))}
          {problem}
          <div className="grid gap-2">
            <Button onClick={pick} loading={busy === "open"} data-autofocus>
              <ImagePlus className="h-4 w-4" aria-hidden /> Choose a photo
            </Button>
            {now && (
              <Button variant="secondary" loading={busy === "remove"} onClick={() => void run("remove", () => removePicture(kind), words.off)}>
                <Trash2 className="h-4 w-4" aria-hidden /> {words.remove}
              </Button>
            )}
          </div>
        </div>
      </Modal>
      <Modal open={step.at === "crop"} onClose={close} title={kind === "avatar" ? "Fit your picture" : "Fit your banner"}>
        {step.at === "crop" && (
          <div className="pic-crop" data-kind={kind}>
            <CropStage photo={step.photo} crop={step.crop} kind={kind} aspect={aspect} onCrop={setCrop} />
            <div className="pic-tools">
              <ZoomBar zoom={step.crop.zoom} onZoom={(z) => setCrop((c, p) => zoomTo(p, aspect, c, z))} />
              <p className="pic-hint text-xs text-fg-muted">
                {looksSoft(step.photo, aspect, step.crop, width)
                  ? "This part of the photo is small, so it may look blurry."
                  : kind === "avatar"
                    ? "Drag to move it. Pinch or use the bar to zoom."
                    : "Drag to move it. Wide screens show the part between the lines."}
              </p>
              {problem}
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={pick} disabled={busy !== null}>
                  Other photo
                </Button>
                <Button className="flex-1" loading={busy === "save"} onClick={() => void run("save", async () => sendPicture(kind, await makePicture(step.photo, kind, step.crop)), words.up)}>
                  Save
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );

  return { change: () => (now ? setStep({ at: "menu" }) : pick()), editor };
}

type SetCrop = (next: (c: Crop, p: OpenPhoto) => Crop) => void;

function CropStage({ photo, crop, kind, aspect, onCrop }: { photo: OpenPhoto; crop: Crop; kind: PictureKind; aspect: number; onCrop: SetCrop }) {
  const stage = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const move = (e: PointerEvent) => {
    const list = fingers.current;
    const was = list.get(e.pointerId);
    const el = stage.current;
    if (!was || !el) return;
    const box = el.getBoundingClientRect();
    const to = { x: e.clientX, y: e.clientY };
    const other = [...list].find(([id]) => id !== e.pointerId)?.[1];
    list.set(e.pointerId, to);
    if (!other) {
      onCrop((c, p) => dragBy(p, aspect, c, (to.x - was.x) / box.width, (to.y - was.y) / box.height));
      return;
    }
    const gap = (a: { x: number; y: number }) => Math.max(12, Math.hypot(a.x - other.x, a.y - other.y));
    const grow = gap(to) / gap(was);
    const mid = { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 };
    onCrop((c, p) =>
      zoomTo(p, aspect, dragBy(p, aspect, c, (to.x - was.x) / 2 / box.width, (to.y - was.y) / 2 / box.height), c.zoom * grow, (mid.x - box.left) / box.width, (mid.y - box.top) / box.height),
    );
  };
  const lift = (e: PointerEvent) => void fingers.current.delete(e.pointerId);

  const key = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowLeft: [0.04, 0], ArrowRight: [-0.04, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] };
    const d = by[e.key];
    if (d) onCrop((c, p) => dragBy(p, aspect, c, ...d));
    else if (e.key === "+" || e.key === "=") onCrop((c, p) => zoomTo(p, aspect, c, c.zoom * 1.15));
    else if (e.key === "-") onCrop((c, p) => zoomTo(p, aspect, c, c.zoom / 1.15));
    else return;
    e.preventDefault();
  };
  const wheel = (e: WheelEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    onCrop((c, p) => zoomTo(p, aspect, c, c.zoom * Math.exp(-e.deltaY / 400), x, y));
  };

  return (
    <div
      ref={stage}
      className="pic-stage"
      data-kind={kind}
      data-testid="crop-stage"
      role="group"
      tabIndex={0}
      aria-label="Your photo. Move it with the arrow keys, zoom with plus and minus."
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (fingers.current.size >= 2) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={lift}
      onKeyDown={key}
      onWheel={wheel}
    >
      <img src={photo.url} alt="" draggable={false} style={placeInFrame(photo, aspect, crop)} />
      <span className="pic-mask" aria-hidden />
    </div>
  );
}

function ZoomBar({ zoom, onZoom }: { zoom: number; onZoom: (z: number) => void }) {
  const button = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded text-fg-soft hover:bg-ink-700 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={button} aria-label="Zoom out" onClick={() => onZoom(zoom / 1.2)}>
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <input
        type="range"
        className="h-11 w-full min-w-0 cursor-pointer accent-accent"
        aria-label="Zoom"
        aria-valuetext={`${Math.round(zoom * 100)} percent`}
        min={0}
        max={100}
        step={1}
        value={Math.round((Math.log(zoom) / Math.log(MAX_ZOOM)) * 100)}
        onChange={(e) => onZoom(MAX_ZOOM ** (Number(e.target.value) / 100))}
      />
      <button type="button" className={button} aria-label="Zoom in" onClick={() => onZoom(zoom * 1.2)}>
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

/** The person's picture on their own page: press it to change it. */
export function MyAvatarButton({ profile, className }: { profile: Profile; className?: string }) {
  const { change, editor } = usePictureEditor("avatar", profile);
  return (
    <span className={cx("relative inline-flex shrink-0 self-start", className)}>
      <button
        type="button"
        onClick={change}
        aria-label={profile.avatar_url ? "Change your picture" : "Add your picture"}
        className="group rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-4 focus-visible:ring-offset-ink-850"
      >
        <Avatar profile={profile} size="xl" className="ring-4 ring-ink-850 transition group-hover:brightness-110" />
        <span className="absolute -bottom-0.5 -right-0.5 inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-ink-850 bg-accent text-accent-fg" aria-hidden>
          <ImagePlus className="h-4 w-4" />
        </span>
      </button>
      {editor}
    </span>
  );
}

/** The button on the person's own banner. */
export function MyBannerButton({ profile, className }: { profile: Profile; className?: string }) {
  const { change, editor } = usePictureEditor("banner", profile);
  return (
    <>
      <button
        type="button"
        onClick={change}
        className={cx(
          "inline-flex h-11 items-center gap-2 rounded border border-white/30 bg-black/65 px-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
          className,
        )}
      >
        <ImagePlus className="h-4 w-4" aria-hidden /> {profile.banner_url ? "Change banner" : "Add a banner"}
      </button>
      {editor}
    </>
  );
}

/** The picture and banner rows in Settings. They save on their own, apart from the form's Save changes. */
export function PictureSettings({ kind, profile }: { kind: PictureKind; profile: Profile }) {
  const { change, editor } = usePictureEditor(kind, profile);
  const now = kind === "avatar" ? profile.avatar_url : profile.banner_url;
  if (kind === "avatar")
    return (
      <>
        <Button variant="secondary" onClick={change}>
          <ImagePlus className="h-4 w-4" aria-hidden /> {now ? "Change picture" : "Add a picture"}
        </Button>
        {editor}
      </>
    );
  return (
    <div>
      <p className="mb-2 text-sm font-medium">Banner</p>
      {now && <img key={now} src={now} alt="Your banner now" className="mb-3 aspect-[3] w-full rounded border border-ink-500 object-cover" referrerPolicy="no-referrer" onError={(e) => e.currentTarget.classList.add("hidden")} />}
      <Button variant="secondary" onClick={change}>
        <ImagePlus className="h-4 w-4" aria-hidden /> {now ? "Change banner" : "Add a banner"}
      </Button>
      {!now && <p className="mt-2 text-xs text-fg-subtle">A wide photo works best. Without one, your accent color makes the banner.</p>}
      {editor}
    </div>
  );
}
