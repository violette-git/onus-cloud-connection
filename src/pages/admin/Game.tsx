/**
 * /admin/game: ONUS Guess at a glance, and songs where players disagree with the artist's label.
 * A song shows after 8 or more guesses when 60 percent or more were sure (Fairly sure or Certain) and
 * disagreed. The label is the artist's own call and stays the answer; this is only a list to look at.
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
        line="The blind listening game. The artist's own label is always the answer. Songs where many sure players disagree with it show here, in case you want a look."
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
            <Panel title="Players disagree with the artist's label" meta={<Pill tone={d.flags.length ? "warn" : "muted"}>{d.flags.length}</Pill>}>
              {d.flags.length === 0 ? (
                <EmptyLine>No song has enough sure players disagreeing yet.</EmptyLine>
              ) : (
                <Table label="Songs where players disagree with the artist's label" minWidth={820}>
                  <thead>
                    <tr>
                      <Th>Song</Th>
                      <Th>Artist's label</Th>
                      <Th right>Guesses</Th>
                      <Th right>Said AI</Th>
                      <Th right>Said AI+Human</Th>
                      <Th right>Said Human+AI</Th>
                      <Th right>Said Human</Th>
                      <Th right>Sure and disagree</Th>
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
                        <Td l="Artist's label">{aiLevelInfo(f.ai_level)?.label ?? "None"}</Td>
                        <Td l="Guesses" right mono>{fmt(f.guesses)}</Td>
                        <Td l="Said AI" right mono>{fmt(f.said_ai)}</Td>
                        <Td l="Said AI+Human" right mono>{fmt(f.said_ai_human)}</Td>
                        <Td l="Said Human+AI" right mono>{fmt(f.said_human_ai)}</Td>
                        <Td l="Said Human" right mono>{fmt(f.said_human)}</Td>
                        <Td l="Sure and disagree" right mono>{Math.round(f.doubt * 100)}%</Td>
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
