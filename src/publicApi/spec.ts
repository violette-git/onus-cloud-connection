/** openapi.json read for the docs page: every path with its parameters, sample answer and fields, references filled in. */
import raw from "./openapi.json";

interface Schema {
  $ref?: string;
  type?: string | string[];
  enum?: Array<string | null>;
  format?: string;
  description?: string;
  items?: Schema;
  oneOf?: Schema[];
  properties?: Record<string, Schema>;
  minimum?: number;
  maximum?: number;
  default?: string | number;
}
export interface Param {
  name: string;
  in: "path" | "query";
  required: boolean;
  text: string;
  type: string;
  options: string[];
  example: string;
  initial: string;
}
export interface Endpoint {
  id: string;
  group: string;
  path: string;
  title: string;
  text: string;
  params: Param[];
  sample: unknown;
  /** What kind of thing it answers with, for the link to its fields. */
  gives: Array<{ name: string; id: string }>;
}
export interface FieldRow {
  name: string;
  type: string;
  text: string;
}
export interface Shape {
  id: string;
  name: string;
  text: string;
  fields: FieldRow[];
}

const doc = raw as unknown as {
  servers: Array<{ url: string }>;
  tags: Array<{ name: string }>;
  paths: Record<string, { get: { operationId: string; tags: string[]; summary: string; description?: string; parameters?: unknown[]; responses: Record<string, unknown> } }>;
  components: { parameters: Record<string, unknown>; schemas: Record<string, Schema> };
};
export const BASE = doc.servers[0]!.url;
export const GROUPS = doc.tags.map((t) => t.name);

const at = (ref: string): unknown => ref.replace(/^#\//, "").split("/").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], doc);
const full = <T extends object>(x: T): T => ("$ref" in x ? (at((x as { $ref: string }).$ref) as T) : x);
const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

/** The things the API hands out, in the order the page shows them. */
const SHAPES: Array<[string, string, string]> = [
  ["Song", "Song", "A song that anyone can open on ONUS."],
  ["Artist", "Artist", "A person with a page on ONUS."],
  ["Playlist", "Playlist", "A playlist or an album. One playlist by its id also has songs."],
  ["Channel", "Channel", "A radio channel."],
  ["OnAir", "On air", "What plays on a channel, and what plays next."],
  ["Person", "Person", "The short form of an artist, inside songs and playlists."],
];
const shapeOf = (ref: string | undefined): string | undefined => ref?.split("/").pop();
const nameOf = (key: string) => SHAPES.find(([k]) => k === key)?.[1];

function typeOf(s: Schema): string {
  const own = shapeOf(s.$ref);
  if (own) return nameOf(own) ?? own;
  if (s.oneOf) return s.oneOf.map(typeOf).join(" or ");
  if (s.enum) return s.enum.includes(null) ? "text or null" : "text";
  const kinds = (Array.isArray(s.type) ? s.type : [s.type ?? "string"]).map((t) =>
    t === "array" ? `list of ${s.items ? typeOf(s.items) : "text"}` : t === "integer" ? "number" : t === "boolean" ? "true or false" : t === "string" ? (s.format === "date-time" ? "time" : s.format === "uri" ? "link" : "text") : t,
  );
  return kinds.join(" or ");
}
const optionsText = (s: Schema): string => {
  const o = (s.enum ?? []).filter((x): x is string => x !== null);
  return o.length ? ` One of ${o.join(", ")}.` : "";
};

export const SHAPE_LIST: Shape[] = SHAPES.map(([key, name, text]) => ({
  id: `shape-${kebab(key)}`,
  name,
  text,
  fields: Object.entries({ ...doc.components.schemas[key]!.properties, ...(key === "Playlist" ? { songs: doc.components.schemas["PlaylistWithSongs"]!.properties!["songs"]! } : {}) }).map(([n, s]) => ({
    name: n,
    type: typeOf(s),
    text: `${s.description ?? full(s).description ?? (s.$ref ? "See Person." : "")}${optionsText(s)}`.trim(),
  })),
}));

function gives(schema: Schema | undefined, found = new Set<string>(), depth = 0): Set<string> {
  if (!schema || depth > 4) return found;
  const own = shapeOf(schema.$ref);
  const key = own === "PlaylistWithSongs" ? "Playlist" : own;
  if (key && nameOf(key) && key !== "Person") {
    found.add(key);
    return found;
  }
  const s = full(schema);
  for (const x of [...Object.values(s.properties ?? {}), ...(s.items ? [s.items] : []), ...(s.oneOf ?? [])]) gives(x, found, depth + 1);
  return found;
}

export const ENDPOINTS: Endpoint[] = Object.entries(doc.paths).map(([path, { get }]) => {
  const ok = (get.responses["200"] as { content: { "application/json": { schema: Schema; example: unknown } } }).content["application/json"];
  return {
    id: kebab(get.operationId),
    group: get.tags[0]!,
    path,
    title: get.summary,
    text: get.description ?? "",
    sample: ok.example,
    gives: [...gives(ok.schema)].map((k) => ({ name: nameOf(k)!, id: `shape-${kebab(k)}` })),
    params: (get.parameters ?? []).map((p) => {
      const x = full(p as { name: string; in: "path" | "query"; required?: boolean; description?: string; schema: Schema; example?: string });
      const range = x.schema.maximum !== undefined ? `${x.schema.minimum ?? 0} to ${x.schema.maximum}` : typeOf(x.schema);
      return {
        name: x.name,
        in: x.in,
        required: x.required === true,
        text: `${x.description ?? ""}${optionsText(x.schema)}${x.schema.default !== undefined ? ` ${x.schema.default} when you leave it out.` : ""}`,
        type: range,
        options: (x.schema.enum ?? []).filter((o): o is string => o !== null),
        example: x.example ?? "",
        initial: x.required ? (x.example ?? "") : "",
      };
    }),
  };
});

export interface ErrorRow {
  code: string;
  status: string;
  text: string;
}
/** Each error once, with the words a caller gets. */
export const ERRORS: ErrorRow[] = [
  { code: "bad_request", status: "400", text: "Something in the call needs fixing. The message names it." },
  { code: "missing_key", status: "401", text: "There is no key in the call. Send it in the Authorization header." },
  { code: "bad_key", status: "401", text: "The key is not right. Check that you copied all of it." },
  { code: "key_off", status: "403", text: "The key is switched off. See your keys on this page." },
  { code: "not_found", status: "404", text: "Nothing has this address, id or handle, or it is not open to other apps. Take it out of your app if you show it." },
  { code: "wrong_method", status: "405", text: "The API only looks things up. Use GET." },
  { code: "too_fast", status: "429", text: "Too many calls in one minute. Wait for the seconds in Retry-After." },
  { code: "over_daily_cap", status: "429", text: "The calls for today are used up, by your key or by everyone together. The day starts again at midnight UTC." },
  { code: "server", status: "500", text: "ONUS could not answer. Try again in a minute." },
  { code: "api_off", status: "503", text: "The whole API is switched off. Try again later." },
];

export type Values = Record<string, string>;
/** The whole address of a call, with what was typed in. */
export function addressOf(e: Endpoint, v: Values): string {
  const path = e.path.replace(/\{(\w+)\}/g, (_, n: string) => encodeURIComponent((v[n] ?? "").trim() || `{${n}}`).replace(/%7B|%7D/g, (x) => (x === "%7B" ? "{" : "}")));
  const q = e.params.filter((p) => p.in === "query" && (v[p.name] ?? "").trim()).map((p) => `${p.name}=${encodeURIComponent(v[p.name]!.trim())}`);
  return `${BASE}${path}${q.length ? `?${q.join("&")}` : ""}`;
}

export const LANGS = ["cURL", "JavaScript", "Python"] as const;
export type Lang = (typeof LANGS)[number];
/** The call in a language, ready to paste. The key is always the stand-in, never a real one. */
export function codeFor(lang: Lang, url: string): string {
  if (lang === "cURL") return `curl "${url}" \\\n  -H "Authorization: Bearer onus_your_key"`;
  if (lang === "JavaScript")
    return `const res = await fetch("${url}", {\n  headers: { Authorization: "Bearer onus_your_key" },\n});\nconst { data, error } = await res.json();\nif (error) throw new Error(error.message);\nconsole.log(data);`;
  return `import json, urllib.request\n\nreq = urllib.request.Request(\n    "${url}",\n    headers={"Authorization": "Bearer onus_your_key", "User-Agent": "my-app/1.0"},\n)\nwith urllib.request.urlopen(req) as res:\n    print(json.load(res)["data"])`;
}
