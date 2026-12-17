import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift } from "lucide-react";
import { getSeal, sealKeys, updateSeal } from "../lib/features/seals";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { ButtonLink } from "../components/ui";
import { SealForm, dateInputToIso, isoToDateInput } from "../components/Seals";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SealEdit() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const valid = UUID.test(id);
  const q = useQuery({ queryKey: sealKeys.detail(id), enabled: valid, queryFn: () => getSeal(id) });
  useTitle(q.data ? `Edit the song for ${q.data.recipient_name}` : null);

  const trail = [
    { to: "/make", label: "Make" },
    { to: "/seals", label: "Sealed songs" },
  ];

  if (valid && q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <Breadcrumbs trail={trail} />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  const seal = q.data;
  if (!valid || !seal)
    return (
      <div className="container-onus py-16">
        <Breadcrumbs trail={trail} />
        <EmptyState
          className="mt-6"
          icon={<Gift className="h-5 w-5" aria-hidden />}
          title="Sealed song not found"
          body="It may have been removed, or it belongs to someone else."
          action={<ButtonLink to="/seals">See your sealed songs</ButtonLink>}
        />
      </div>
    );

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={trail} current="Edit" />
        <div className="mt-6">
          <PageHeader
            eyebrow="Sealed song"
            title={`Edit the sealed song for ${seal.recipient_name}`}
            description="Changes show the next time they open the link. The private link stays the same."
          />
        </div>
        <div className="mt-10">
          <SealForm
            initial={{
              recipientName: seal.recipient_name,
              title: seal.title,
              sunoUrl: seal.suno_url,
              lyricLine: seal.lyric_line ?? "",
              message: seal.message ?? "",
              unlockDate: isoToDateInput(seal.unlock_at),
            }}
            draftName={`seal-edit:${seal.id}`}
            submitLabel="Save changes"
            onCancel={() => navigate("/seals")}
            onSubmit={async (v, clearDraft) => {
              try {
                await updateSeal(seal.id, {
                  recipientName: v.recipientName,
                  title: v.title,
                  sunoUrl: v.sunoUrl,
                  lyricLine: v.lyricLine,
                  message: v.message,
                  unlockAt: dateInputToIso(v.unlockDate),
                });
                clearDraft();
                await qc.invalidateQueries({ queryKey: sealKeys.all });
                toast.success("Your changes were saved.");
                navigate("/seals", { state: { created: seal.id } });
                return null;
              } catch (err) {
                return friendlyError(err);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
