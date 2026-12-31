/**
 * /sitemap.xml for search engines, served by the Pages worker (src/og/worker.ts).
 *
 * Lists the public pages, plus public songs (/songs/<id>) and profiles (/u/<handle>) read from Supabase REST
 * with the publishable (anon) key, so only rows anyone can already read are listed (hidden songs stay out
 * through row level security). Capped at SITEMAP_ROW_CAP rows per kind, cached at the edge for an hour.
 * If Supabase does not answer, the sitemap still lists the public pages.
 */

import { GUIDE_SLUGS } from "../guides/slugs";

export const SITEMAP_PATH = "/sitemap.xml";
export const SITEMAP_TTL = 3600;
export const SITEMAP_ROW_CAP = 5000;

/** Public pages anyone can open signed out. */
export const STATIC_PAGES: ReadonlyArray<{ path: string; changefreq: "daily" | "weekly" | "monthly"; priority: string }> = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/radio", changefreq: "daily", priority: "0.9" },
  { path: "/explore", changefreq: "daily", priority: "0.8" },
  { path: "/collabs", changefreq: "daily", priority: "0.7" },
  { path: "/requests", changefreq: "daily", priority: "0.7" },
  { path: "/forum", changefreq: "daily", priority: "0.6" },
  { path: "/chat", changefreq: "daily", priority: "0.5" },
  { path: "/rooms", changefreq: "weekly", priority: "0.5" },
  { path: "/challenges", changefreq: "weekly", priority: "0.6" },
  { path: "/curators", changefreq: "weekly", priority: "0.5" },
  { path: "/battles", changefreq: "daily", priority: "0.6" },
  { path: "/swap", changefreq: "weekly", priority: "0.5" },
  { path: "/make", changefreq: "weekly", priority: "0.5" },
  { path: "/play", changefreq: "weekly", priority: "0.5" },
  { path: "/tokens", changefreq: "weekly", priority: "0.4" },
  { path: "/find", changefreq: "weekly", priority: "0.4" },
  { path: "/recipes", changefreq: "weekly", priority: "0.4" },
  { path: "/relays", changefreq: "weekly", priority: "0.4" },
  { path: "/lineups", changefreq: "weekly", priority: "0.4" },
  { path: "/help", changefreq: "weekly", priority: "0.6" },
  { path: "/developers", changefreq: "monthly", priority: "0.4" },
  { path: "/terms", changefreq: "monthly", priority: "0.2" },
  { path: "/privacy", changefreq: "monthly", priority: "0.2" },
  { path: "/copyright", changefreq: "monthly", priority: "0.2" },
  { path: "/child-safety", changefreq: "monthly", priority: "0.2" },
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE = /^[A-Za-z0-9_]{1,40}$/;

export function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/** A W3C date (YYYY-MM-DD) from a timestamp, or null when it can't be read. */
export function lastmod(ts: unknown): string | null {
  if (typeof ts !== "string") return null;
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export interface SitemapRows {
  songs: unknown;
  profiles: unknown;
}

function url(origin: string, path: string, extra: { lastmod?: string | null; changefreq?: string; priority?: string } = {}): string {
  const parts = [`<loc>${escapeXml(origin + path)}</loc>`];
  if (extra.lastmod) parts.push(`<lastmod>${extra.lastmod}</lastmod>`);
  if (extra.changefreq) parts.push(`<changefreq>${extra.changefreq}</changefreq>`);
  if (extra.priority) parts.push(`<priority>${extra.priority}</priority>`);
  return `  <url>${parts.join("")}</url>`;
}

/** Builds the sitemap XML. Rows that aren't well formed are skipped, never echoed. */
export function buildSitemap(origin: string, rows: SitemapRows): string {
  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
  for (const p of STATIC_PAGES) out.push(url(origin, p.path, { changefreq: p.changefreq, priority: p.priority }));
  for (const slug of GUIDE_SLUGS) out.push(url(origin, `/help/${slug}`, { changefreq: "monthly", priority: "0.5" }));
  const seen = new Set<string>();
  const songs = Array.isArray(rows.songs) ? rows.songs.slice(0, SITEMAP_ROW_CAP) : [];
  for (const r of songs) {
    const id = (r as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || !UUID.test(id)) continue;
    const path = `/songs/${id.toLowerCase()}`;
    if (seen.has(path)) continue;
    seen.add(path);
    out.push(url(origin, path, { lastmod: lastmod((r as { created_at?: unknown }).created_at), changefreq: "weekly", priority: "0.6" }));
  }
  const profiles = Array.isArray(rows.profiles) ? rows.profiles.slice(0, SITEMAP_ROW_CAP) : [];
  for (const r of profiles) {
    const handle = (r as { handle?: unknown } | null)?.handle;
    if (typeof handle !== "string" || !HANDLE.test(handle)) continue;
    const path = `/u/${encodeURIComponent(handle)}`;
    if (seen.has(path.toLowerCase())) continue;
    seen.add(path.toLowerCase());
    out.push(url(origin, path, { changefreq: "weekly", priority: "0.5" }));
  }
  out.push("</urlset>");
  return `${out.join("\n")}\n`;
}

export interface SitemapConfig {
  supabaseUrl: string;
  supabaseKey: string;
}

async function rows(cfg: SitemapConfig, path: string): Promise<unknown> {
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
      headers: { apikey: cfg.supabaseKey, accept: "application/json" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

export async function sitemapXml(origin: string, cfg: SitemapConfig): Promise<string> {
  const [songs, profiles] = await Promise.all([
    rows(cfg, `songs?select=id,created_at&order=created_at.desc&limit=${SITEMAP_ROW_CAP}`),
    rows(cfg, `profiles?select=handle&order=created_at.desc&limit=${SITEMAP_ROW_CAP}`),
  ]);
  return buildSitemap(origin, { songs, profiles });
}
