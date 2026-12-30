import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PAGE_SIZE, adminKeys, fetchSongs, fetchSongsWindow, parseWindow, utcDay, type AdminSongRow, type SongFilter } from "../../lib/features/admin";
import { toolInfo } from "../../lib/tools";
import { SearchBox, useOffset } from "./SearchBox";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, LinkRow, Loadable, Pager, Panel, Pill, PillTabs, SongLink, Table, Td, Th, UserLink, WINDOW_PARAMS, fmt, shortDate, useCan, useTab, windowLabel } from "./kit";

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
  const win = parseWindow((k) => (k === "step" ? null : params.get(k)));
  const [offset, setOffset] = useOffset(PAGE_SIZE);
  const listQ = useQuery({
    queryKey: adminKeys.songs(query, filter, offset),
    queryFn: () => fetchSongs({ query, filter, offset }),
    placeholderData: (prev) => prev,
    enabled: !win,
  });
  const winQ = useQuery({
    queryKey: adminKeys.songsWindow(query, filter, win),
    queryFn: () => fetchSongsWindow({ query, filter, window: win! }),
    placeholderData: (prev) => prev,
    enabled: Boolean(win),
  });
  // One shape for the table: a server page, or a page of the rows filtered here by date.
  const q = win
    ? { ...winQ, data: winQ.data ? { total: winQ.data.rows.length, rows: winQ.data.rows.slice(offset, offset + PAGE_SIZE), complete: winQ.data.complete } : undefined }
    : { ...listQ, data: listQ.data ? { ...listQ.data, complete: true } : undefined };
  return (
    <>
      <AdminHeader kicker="Admin" title="Songs" line="Every song on ONUS, with how it was made, whether it has a file and whether it may play on the radio. Press a song for everything about it." />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBox label="Search songs" placeholder="Title or @handle" />
        <PillTabs param="filter" label="Filter songs" value={filter} options={FILTERS.map((f) => ({ value: f, label: FILTER_LABEL[f] }))} />
      </div>
      {win && (
        <ActiveFilter
          label={windowLabel(win, "Added")}
          clear={WINDOW_PARAMS}
          note={winQ.data && !winQ.data.complete ? `Showing matches from the newest ${fmt(winQ.data.scanned)} songs.` : "Filtered by date here in the browser."}
        />
      )}
      <Panel title="Songs" meta={q.data ? `${fmt(q.data.total)} found` : null} id="songs-list" bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `No songs match "${query}".` : win ? "No songs were added then." : "No songs here yet."}</EmptyLine>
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
  const canAn = useCan("analytics");
  const canProv = useCan("provenance");
  const to = `/admin/songs/${s.id}`;
  return (
    <LinkRow to={to} state={{ song: s }}>
      <Td>
        <SongLink id={s.id} title={s.title} row={s} />
        <span className="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">
          {s.handle && <UserLink id={s.owner_id || null} handle={s.handle} />}
          {s.hidden_at && (
            <AnyLink to="/admin/songs?filter=hidden">
              <Pill tone="warn">Hidden</Pill>
            </AnyLink>
          )}
        </span>
      </Td>
      <Td l="Made with">
        <span className="text-fg-soft">{s.made_with ? toolInfo(s.made_with).label : "Unknown"}</span>
        {s.made_plan && <span className="ml-1.5 font-mono text-xs text-fg-subtle">{s.made_plan}</span>}
      </Td>
      <Td l="File">
        <AnyLink to={s.has_file ? "/admin/songs?filter=has_file" : "/admin/songs?filter=no_file"} title={s.has_file ? "All songs with a file" : "All songs without a file"}>
          {s.has_file ? <Pill tone={s.file_status === "active" ? "success" : "warn"}>{s.file_status ?? "file"}</Pill> : <Pill tone="muted">None</Pill>}
        </AnyLink>
      </Td>
      <Td l="Radio">
        <AnyLink to={s.radio_ok ? "/admin/songs?filter=on_radio" : s.has_file ? (canProv ? "/admin/provenance" : "/admin/songs?filter=has_file") : "/admin/songs?filter=no_file"} title={s.radio_ok ? "All songs on the radio" : s.has_file ? "Radio review queue" : "Songs without a file"}>
          {s.radio_ok ? <Pill tone="success">Cleared</Pill> : <Pill tone={s.has_file ? "warn" : "muted"}>{s.has_file ? "Not cleared" : "No"}</Pill>}
        </AnyLink>
      </Td>
      <Td l="Plays, 30 d" right>{canAn ? <AnyLink to="/admin/analytics#an-top-songs" className="hover:text-accent-text">{fmt(s.plays_30d)}</AnyLink> : fmt(s.plays_30d)}</Td>
      <Td l="Likes" right>
        <AnyLink to={`/songs/${s.id}`} className="hover:text-accent-text" title="Open the song page">
          {fmt(s.likes)}
        </AnyLink>
      </Td>
      <Td l="Added" right className="whitespace-nowrap text-fg-muted">
        <AnyLink to={`/admin/songs?day=${utcDay(s.created_at) ?? ""}`} className="hover:text-fg" title="Songs added that day">
          {shortDate(s.created_at)}
        </AnyLink>
      </Td>
    </LinkRow>
  );
}
