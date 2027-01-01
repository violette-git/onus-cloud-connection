// Builds dist-mock/: the site with labeled demo data (scripts/mock-boot.mjs) for a throwaway preview.
// Never deploy dist-mock to production. Run after `npm run build`.
import { cpSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const out = join(root, "dist-mock");
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
for (const f of ["_worker.js", "_routes.json", "sw.js"]) if (existsSync(join(out, f))) rmSync(join(out, f));
const define = { "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://lskrhgtxospgnjucjtdp.supabase.co") };
// mock-social.mjs reads its JSON from disk (Node only); in the browser bundle it imports the JSON instead.
const browserSocial = {
  name: "mock-social-browser",
  transform(code, id) {
    if (!id.endsWith("mock-social.mjs")) return null;
    return code
      .replace(/import \{ readFileSync \} from "node:fs";\n/, "")
      .replace(/import \{ fileURLToPath \} from "node:url";\n/, "")
      .replace(/import \{ dirname, join \} from "node:path";\n/, 'import launchJson from "../src/lib/features/socialLaunchPosts.json";\n')
      .replace(/const root = .*\n/, "")
      .replace(/const launch = JSON\.parse\(readFileSync\(.*\)\);/, "const launch = launchJson;");
  },
};
// mock-tokens.mjs reads the rules from the migration on disk; in the browser bundle the text is put in instead.
const browserTokens = {
  name: "mock-tokens-browser",
  transform(code, id) {
    if (!id.endsWith("mock-tokens.mjs")) return null;
    const sql = readFileSync(join(root, "supabase/migrations/20261231190000_onus_tokens.sql"), "utf8");
    return code.replace(/import \{ readFileSync \} from "node:fs";\n/, "").replace(/readFileSync\(new URL\(.*?import\.meta\.url\), "utf8"\)/, () => JSON.stringify(sql));
  },
};
await build({ input: join(root, "scripts/mock-boot.mjs"), platform: "browser", logLevel: "warn", plugins: [browserSocial, browserTokens], transform: { define }, output: { file: join(out, "mock-boot.js"), format: "iife" } });
let html = readFileSync(join(out, "index.html"), "utf8");
html = html.replace("<head>", '<head>\n    <meta name="robots" content="noindex" />\n    <script src="/mock-boot.js"></script>');
writeFileSync(join(out, "index.html"), html);
writeFileSync(join(out, "_headers"), "/*\n  X-Robots-Tag: noindex\n");
console.log("dist-mock ready");
