import { useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";

/** A search box bound to the ?q= param, updated 300 ms after typing stops. */
export function SearchBox({ placeholder, label }: { placeholder: string; label: string }) {
  const [params, setParams] = useSearchParams();
  const current = params.get("q") ?? "";
  const [text, setText] = useState(current);
  const id = useId();

  useEffect(() => setText(current), [current]);
  useEffect(() => {
    if (text === current) return;
    const t = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      if (text.trim()) next.set("q", text.trim());
      else next.delete("q");
      next.delete("page");
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(t);
  }, [text, current, params, setParams]);

  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input id={id} type="search" className="input py-2 pl-9 text-sm max-[859px]:min-h-11" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  );
}

/** Page number from ?page= (1 based) as an offset. */
export function useOffset(pageSize: number): [number, (offset: number) => void] {
  const [params, setParams] = useSearchParams();
  const pageNo = Math.max(1, Number(params.get("page") ?? 1) || 1);
  const set = (offset: number) => {
    const next = new URLSearchParams(params);
    const p = Math.floor(offset / pageSize) + 1;
    if (p > 1) next.set("page", String(p));
    else next.delete("page");
    setParams(next, { replace: true });
  };
  return [(pageNo - 1) * pageSize, set];
}
