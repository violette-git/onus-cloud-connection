"""Packs a built site for a Cloudflare Pages direct upload: batches of files as the assets API takes them, and the rest.

    python3 -I scripts/pack-dist.py dist pack
"""
import base64, json, os, re, sys
from blake3 import blake3
ROOT, OUT = sys.argv[1], sys.argv[2]
SPECIAL = {"_worker.js", "_routes.json", "_headers", "_redirects"}
TYPES = {"js": "application/javascript", "css": "text/css", "html": "text/html", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp",
         "woff2": "font/woff2", "json": "application/json", "webmanifest": "application/manifest+json", "txt": "text/plain", "xml": "application/xml", "ico": "image/x-icon"}
os.makedirs(OUT, exist_ok=True)
manifest, assets, special = {}, {}, {}
for folder, _, names in os.walk(ROOT):
    for name in names:
        full = os.path.join(folder, name)
        rel = os.path.relpath(full, ROOT)
        raw = open(full, "rb").read()
        if re.search(rb"sb_secret_\w+|service_role|BEGIN [A-Z ]*PRIVATE KEY|ghp_\w+|sk_live\w+", raw):
            sys.exit(f"{rel} looks like it holds a secret")
        if rel in SPECIAL:
            special[rel] = raw.decode()
            continue
        ext = os.path.splitext(name)[1][1:]
        b64 = base64.b64encode(raw).decode()
        h = blake3((b64 + ext).encode()).hexdigest()[:32]
        manifest["/" + rel] = h
        assets[h] = {"key": h, "value": b64, "metadata": {"contentType": TYPES.get(ext, "application/octet-stream")}, "base64": True}
batches, size = [[]], 0
for a in assets.values():
    if batches[-1] and size + len(a["value"]) > 3_000_000:
        batches.append([])
        size = 0
    batches[-1].append(a)
    size += len(a["value"])
for i, b in enumerate(batches):
    json.dump(b, open(f"{OUT}/b{i}.json", "w"))
json.dump({"manifest": manifest, "special": special, "batches": len(batches), "hashes": list(assets)}, open(f"{OUT}/index.json", "w"))
print(len(manifest), "files in", len(batches), "batches; special:", sorted(special))
