import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError } from "../../lib/errors";
import { fetchSocialPrefs, saveSocialPrefs, sendKeys, type SocialPrefs } from "../../lib/features/sendSong";
import { RadioRow } from "../CollabFinding";
import { FormError, Toggle } from "../Field";
import { ErrorState } from "../States";
import { useToast } from "../Toast";

/** Settings: who can send you songs, tag you or add you, whether your likes show in the feed, and "Seen" on messages. Saves on its own. */
export function SocialPrefsCard({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const key = sendKeys.prefs(uid);
  const q = useQuery({ queryKey: key, queryFn: () => fetchSocialPrefs(uid) });
  const change = async (part: Partial<SocialPrefs>) => {
    const was = q.data;
    if (!was) return;
    const next = { ...was, ...part };
    setError(null);
    qc.setQueryData(key, next);
    try {
      await saveSocialPrefs(uid, next);
      toast.success("Saved.");
    } catch (err) {
      qc.setQueryData(key, was);
      setError(friendlyError(err, "ONUS could not save that just now. Nothing changed. Try again."));
    }
  };
  return (
    <section id="songs-and-tags" className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="songs-and-tags-h">
      <h2 id="songs-and-tags-h" className="text-lg font-[750]">
        You and other people
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">A friend is someone you follow who follows you back. People you blocked can't do any of it.</p>
      {q.isError ? (
        <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.data ? (
        <div className="skeleton h-28 w-full" aria-busy="true" />
      ) : (
        <div className="space-y-5">
          <RadioRow
            label="Who can send you songs"
            value={q.data.songs_from}
            onChange={(songs_from) => void change({ songs_from })}
            options={[
              { id: "friends", label: "Friends" },
              { id: "off", label: "No one" },
            ]}
            hint="Songs land in your messages. Someone you wrote to can send you one too."
          />
          <RadioRow
            label="Who can tag you in comments"
            value={q.data.tags_from}
            onChange={(tags_from) => void change({ tags_from })}
            options={[
              { id: "anyone", label: "Anyone" },
              { id: "following", label: "People you follow" },
              { id: "off", label: "No one" },
            ]}
            hint="A tag sends you a notification and links to your page."
          />
          <RadioRow
            label="Who can add you to groups and playlists"
            value={q.data.together_from}
            onChange={(together_from) => void change({ together_from })}
            options={[
              { id: "friends", label: "Friends" },
              { id: "off", label: "No one" },
            ]}
            hint="A playlist asks you first. You can leave a group or a playlist whenever you like."
          />
          <Toggle checked={q.data.likes_in_feed} onChange={(likes_in_feed) => void change({ likes_in_feed })} label="Show my likes in my followers' feeds" description="Off, your likes still count and show on the song itself." />
          <div id="read-receipts" className="scroll-mt-28">
            <Toggle checked={q.data.read_receipts} onChange={(read_receipts) => void change({ read_receipts })} label={'Show "Seen" on messages'} description="On, people see when you read their messages, and you see when they read yours. Off, neither shows, in private messages and in groups." />
          </div>
          <FormError message={error} />
        </div>
      )}
    </section>
  );
}
