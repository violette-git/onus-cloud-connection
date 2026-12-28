"""Is the restored database the same as the copy? Prints counts only: the rows are private."""
import re, sys

def parts(path):
    tables, rules, cur = {}, [], None
    with open(path, encoding="utf-8", newline="\n") as f:
        next(f)  # The first line holds the time.
        for line in f:
            if cur is not None:
                if line == "\\.\n": cur = None
                else: tables[cur].append(line)
            elif line.startswith("COPY "):
                cur = line.split(" ")[1]; tables[cur] = []; rules.append(line)
            else: rules.append(line)
    return tables, rules

(a, ra), (b, rb) = parts(sys.argv[1]), parts(sys.argv[2])
# Every row must be there, letter for letter. Their order may differ: a database that loads rows of mixed
# lengths fills the gaps on earlier pages, so the stored order moves (seen with radio_plays).
bad = [t for t in sorted(set(a) | set(b)) if sorted(a.get(t, [])) != sorted(b.get(t, []))]
moved = [t for t in a if t not in bad and a[t] != b[t]]
# Postgres writes "((a AND b) AND c)" back as "(a AND b AND c)": the same rule with fewer brackets.
plain = lambda ls: [re.sub(r"[()]", "", l) if " ADD CONSTRAINT " in l and " CHECK " in l else l for l in ls]
ra, rb = plain(ra), plain(rb)
print(f"Tables with rows: {len(a)} in the copy, {len(b)} after restoring. Rows: {sum(map(len, a.values()))} and {sum(map(len, b.values()))}.")
if moved: print("Same rows, stored in another order:", ", ".join(moved))
for t in bad: print(f"DIFFERENT: {t}: {len(a.get(t, []))} rows and {len(b.get(t, []))}")
kinds = lambda ls: len([l for l in ls if re.match(r"(CREATE|ALTER|GRANT|REVOKE)", l)])
print(f"Rules (tables, functions, permissions): {kinds(ra)} in the copy, {kinds(rb)} after restoring.")
if ra != rb:
    # Rules are public already (supabase/migrations), so their first words are safe to show.
    sa, sb = set(ra), set(rb)
    for l in [x for x in ra if x not in sb][:15]: print("ONLY IN COPY:", l[:110].rstrip())
    for l in [x for x in rb if x not in sa][:15]: print("ONLY AFTER RESTORING:", l[:110].rstrip())
if bad or ra != rb: print("RESULT: not the same"); sys.exit(1)
print("RESULT: the same, every row and every rule")
