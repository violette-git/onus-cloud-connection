import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { RequestForm, type RequestValues } from "../components/RequestForm";

export default function RequestNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (values: RequestValues) => {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase
      .from("song_requests")
      .insert({ ...values, requester_id: user!.id })
      .select("id")
      .single();
    setBusy(false);
    if (err || !data) {
      setError(friendlyError(err));
      return false;
    }
    await qc.invalidateQueries({ queryKey: ["requests"] });
    await qc.invalidateQueries({ queryKey: ["landing"] });
    navigate(`/requests/${(data as { id: string }).id}`);
    return true;
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader eyebrow="New request" title="Request a song" description="Describe the song you want. Suno artists can claim it, and you choose who makes it." />
        <div className="card mt-10 p-6 sm:p-8">
          <RequestForm submitLabel="Post request" onSubmit={submit} busy={busy} serverError={error} onCancel={() => navigate(-1)} />
        </div>
      </div>
    </div>
  );
}
