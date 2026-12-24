"""Lists a built site for a Cloudflare Pages direct upload: path, content hash (as wrangler makes it) and type.

    python3 scripts/pages-manifest.py dist deploy-manifest.json

The worker, routes, headers and redirects are not assets, so they are listed apart, under "special".
"""
import base64
import json
import os
import sys

from blake3 import blake3

ROOT, OUT = sys.argv[1], sys.argv[2]
SPECIAL = {"_worker.js", "_routes.json", "_headers", "_redirects"}
TYPES = {
    "js": "application/javascript", "css": "text/css", "html": "text/html", "svg": "image/svg+xml", "png": "image/png",
    "jpg": "image/jpeg", "webp": "image/webp", "woff2": "font/woff2", "woff": "font/woff", "json": "application/json",
    "webmanifest": "application/manifest+json", "txt": "text/plain", "xml": "application/xml", "ico": "image/x-icon",
}
files, special = {}, []
for folder, _, names in os.walk(ROOT):
    for name in names:
        full = os.path.join(folder, name)
        rel = os.path.relpath(full, ROOT)
        if rel in SPECIAL:
            special.append(rel)
            continue
        ext = os.path.splitext(name)[1][1:]
        with open(full, "rb") as f:
            b64 = base64.b64encode(f.read()).decode()
        files["/" + rel] = {"hash": blake3((b64 + ext).encode()).hexdigest()[:32], "type": TYPES.get(ext, "application/octet-stream"), "size": os.path.getsize(full)}
with open(OUT, "w") as f:
    json.dump({"files": files, "special": sorted(special)}, f)
print(len(files), "files,", sum(v["size"] for v in files.values()), "bytes, special:", sorted(special))
