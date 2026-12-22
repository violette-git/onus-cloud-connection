/**
 * /admin/game: ONUS Guess at a glance, and songs whose AI label players doubt.
 * A song is flagged after 8 or more guesses when 60 percent or more of them were sure (Fairly sure or
 * Certain) and wrong. That is a hint to look again, never proof: the artist's label stays the answer.
 */
import { useQuery } from "@tanstack/react-query";
import { fetchAdminGame } from "../../lib/features/guessGame";
import { aiLevelInfo } from "../../lib/tools";
import { AdminHeader, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, Panel, Pill, SongLink, Table, Td, Th, UserLink, fmt } from "./kit";

export default function AdminGame() {
  return (
    <CapGate cap="provenance">
      <GameBody />
    </CapGate>
  );
}

function GameBody() {
  const q = useQuery({ queryKey: ["admin", "game"], queryFn: fetchAdminGame, staleTime: 30_000 });
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="ONUS Guess"
        line="The blind listening game. Songs with many sure, wrong guesses may carry the wrong AI label, so they show here for a second look."
      />
      <Loadable q={q} rows={4}>
        {(d) => (
          <div className="space-y-6">
            <KpiGrid>
              <Kpi label="Songs in the game" value={fmt(d.pool)} note="A file, an AI label, not opted out" tone={d.pool < 10 ? "warn" : "accent"} />
              <Kpi label="Waiting on a label" value={fmt(d.labelled_with_file_missing_label)} note="Have a cleared file but no AI label" tone="fg" />
              <Kpi label="Players this week" value={fmt(d.players_7d)} tone="fg" />
              <Kpi label="Guesses this week" value={fmt(d.guesses_7d)} tone="fg" />
            </KpiGrid>
            <Panel title="Labels players doubt" meta={<Pill tone={d.flags.length ? "warn" : "muted"}>{d.flags.length}</Pill>}>
              {d.flags.length === 0 ? (
                <EmptyLine>No song has enough sure, wrong guesses to flag yet.</EmptyLine>
              ) : (
                <Table label="Songs whose AI label players doubt" minWidth={720}>
                  <thead>
                    <tr>
                      <Th>Song</Th>
                      <Th>Label</Th>
                      <Th right>Guesses</Th>
                      <Th right>Said AI</Th>
                      <Th right>Said AI and human</Th>
                      <Th right>Said human</Th>
                      <Th right>Sure and wrong</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.flags.map((f) => (
                      <tr key={f.song_id}>
                        <Td>
                          <SongLink id={f.song_id} title={f.title} />
                          <span className="block text-xs text-fg-muted">
                            <UserLink handle={f.handle} />
                          </span>
                        </Td>
                        <Td>{aiLevelInfo(f.ai_level)?.label ?? "None"}</Td>
                        <Td right mono>{fmt(f.guesses)}</Td>
                        <Td right mono>{fmt(f.said_ai)}</Td>
                        <Td right mono>{fmt(f.said_mixed)}</Td>
                        <Td right mono>{fmt(f.said_human)}</Td>
                        <Td right mono>{Math.round(f.doubt * 100)}%</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Panel>
          </div>
        )}
      </Loadable>
    </>
  );
}
