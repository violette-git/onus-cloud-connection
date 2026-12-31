/** One member's ONUS tokens, line by line, with a way to take one back. */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "../../components/ui";
import { count, fetchAdminTokens, takeTokens, tokenKeys, type AdminTokenLine } from "../../lib/features/tokens";
import { ActionDialog } from "./ActionDialog";
import { EmptyLine, Loadable, Panel, Pill, Table, Td, Th, UserLink, dateTime } from "./kit";

export function UserTokens({ userId, handle }: { userId: string; handle: string }) {
  const qc = useQueryClient();
  const key = [...tokenKeys.all, "admin", userId];
  const q = useQuery({ queryKey: key, queryFn: () => fetchAdminTokens(userId) });
  const [line, setLine] = useState<AdminTokenLine | null>(null);
  return (
    <Panel title="ONUS tokens" meta={q.data ? count(q.data.total) : undefined} id="ud-tokens" bodyClass="p-0">
      <Loadable q={q} rows={2}>
        {(d) =>
          !d?.lines.length ? (
            <EmptyLine>{d?.on ? "None yet." : "None. The ONUS tokens switch is off."}</EmptyLine>
          ) : (
            <Table label="ONUS tokens" minWidth={560}>
              <thead>
                <tr>
                  <Th>For</Th>
                  <Th>Tokens</Th>
                  <Th>When</Th>
                  <Th>With</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {d.lines.map((l) => (
                  <tr key={l.id}>
                    <Td className="text-fg-soft">{l.title}</Td>
                    <Td l="Tokens" className="tabular-nums">{l.amount}</Td>
                    <Td l="When" className="whitespace-nowrap text-fg-muted">{dateTime(l.at)}</Td>
                    <Td l="With">{l.from ? <UserLink handle={l.from} /> : <span className="text-fg-subtle">Nobody</span>}</Td>
                    <Td l="Status">
                      {l.gone_why ? (
                        <Pill tone="muted">{l.gone_why === "admin" ? "Taken back" : "Gone with the thing"}</Pill>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => setLine(l)}>
                          Take back
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )
        }
      </Loadable>
      <ActionDialog
        open={line !== null}
        onClose={() => setLine(null)}
        title={`Take back ${line?.amount ?? ""} tokens from @${handle}?`}
        description={`"${line?.title ?? ""}" stops counting for good. They aren't told.`}
        confirmLabel="Take back"
        danger
        note
        noteLabel="Why (saved in the audit log)"
        onConfirm={async (why) => {
          await takeTokens(line!.id, why ?? "");
          await qc.invalidateQueries({ queryKey: tokenKeys.all });
        }}
      />
    </Panel>
  );
}
