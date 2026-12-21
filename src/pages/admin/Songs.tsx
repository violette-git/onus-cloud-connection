import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PAGE_SIZE, adminKeys, fetchSongs, type AdminSongRow, type SongFilter } from "../../lib/features/admin";
import { toolInfo } from "../../lib/tools";
import { SearchBox, useOffset } from "./SearchBox";
import { AdminHeader, CapGate, EmptyLine, Loadable, Pager, Panel, Pill, PillTabs, Table, Td, Th, fmt, shortDate, useTab } from "./kit";

const FILTERS = ["all", "on_radio", "has_file", "no_file", "hidden"] as const;
const FILTER_LABEL: Record<SongFilter, string> = { all: "All", on_radio: "On radio", has_file: "Has file", no_file: "No file", hidden: "Hidden" };

export default function AdminSongs() {
  return (
    <CapGate cap="songs">
      <SongsBody />
    </CapGate>
  );
}

function SongsBody() {
  const [params] = useSearchParams();
  const query = params.get("q") ?? "";
  const filter = useTab<SongFilter>("filter", FILTERS, "all");
  const [offset, setOffset] = useOffset(PAGE_SIZE);
  const q = useQuery({ queryKey: adminKeys.songs(query, filter, offset), queryFn: () => fetchSongs({ query, filter, offset }), placeholderData: (prev) => prev });
  return (
    <>
      <AdminHeader kicker="Admin" title="Songs" line="Every song on ONUS, with how it was made, whether it has a file and whether it may play on the radio." />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBox label="Search songs" placeholder="Title or @handle" />
        <PillTabs param="filter" label="Filter songs" value={filter} options={FILTERS.map((f) => ({ value: f, label: FILTER_LABEL[f] }))} />
      </div>
      <Panel title="Songs" meta={q.data ? `${fmt(q.data.total)} found` : null} id="songs-list" bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `No songs match "${query}".` : "No songs here yet."}</EmptyLine>
            ) : (
              <>
                <Table label="Songs" minWidth={860}>
                  <thead>
                    <tr>
                      <Th>Song</Th>
                      <Th>Made with</Th>
                      <Th>File</Th>
                      <Th>Radio</Th>
                      <Th right>Plays, 30 d</Th>
                      <Th right>Likes</Th>
                      <Th right>Added</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((s) => (
                      <SongRow key={s.id} s={s} />
                    ))}
                  </tbody>
                </Table>
                <Pager offset={offset} pageSize={PAGE_SIZE} total={d.total} onChange={setOffset} />
              </>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}

function SongRow({ s }: { s: AdminSongRow }) {
  return (
    <tr className="hover:bg-ink-800/50">
      <Td>
        <Link to={`/songs/${s.id}`} className="font-medium text-fg hover:text-accent-text">
          {s.title}
        </Link>
        <span className="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">
          {s.handle && (
            <Link to={`/u/${s.handle}`} className="hover:text-fg">
              @{s.handle}
            </Link>
          )}
          {s.hidden_at && <Pill tone="warn">Hidden</Pill>}
        </span>
      </Td>
      <Td>
        <span className="text-fg-soft">{s.made_with ? toolInfo(s.made_with).label : "Unknown"}</span>
        {s.made_plan && <span className="ml-1.5 font-mono text-xs text-fg-subtle">{s.made_plan}</span>}
      </Td>
      <Td>{s.has_file ? <Pill tone={s.file_status === "active" ? "success" : "warn"}>{s.file_status ?? "file"}</Pill> : <Pill tone="muted">None</Pill>}</Td>
      <Td>{s.radio_ok ? <Pill tone="success">Cleared</Pill> : <Pill tone={s.has_file ? "warn" : "muted"}>{s.has_file ? "Not cleared" : "No"}</Pill>}</Td>
      <Td right>{fmt(s.plays_30d)}</Td>
      <Td right>{fmt(s.likes)}</Td>
      <Td right className="whitespace-nowrap text-fg-muted">
        {shortDate(s.created_at)}
      </Td>
    </tr>
  );
}
