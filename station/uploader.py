#!/usr/bin/env python3
"""Pushes the station's HLS files to Cloudflare R2 (S3 API) and cleans up old segments.

Order matters: new segments go up first, then the playlists that point at them, so a
player never sees a playlist naming a segment that is not there yet.
Credentials come only from environment variables. Nothing secret is printed.
"""
import os, time, boto3
from botocore.config import Config

OUT_DIR = os.environ.get("OUT_DIR", "/data/out")
BUCKET = os.environ["R2_BUCKET"]
PREFIX = os.environ.get("R2_PREFIX", "")  # e.g. "" so files land at hls/... and now.json
KEEP_SECONDS = int(os.environ.get("KEEP_SECONDS", "300"))
INTERVAL = float(os.environ.get("UPLOAD_INTERVAL", "1"))

s3 = boto3.client(
    "s3",
    endpoint_url="https://%s.r2.cloudflarestorage.com" % os.environ["R2_ACCOUNT_ID"],
    aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
    aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
    region_name="auto",
    config=Config(retries={"max_attempts": 3, "mode": "standard"}),
)

TYPES = {".m3u8": ("application/vnd.apple.mpegurl", "public, max-age=2"),
         ".ts": ("video/mp2t", "public, max-age=31536000, immutable"),
         ".json": ("application/json", "no-cache")}


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def key_for(rel):
    # local out/hi/seg_1.ts -> hls/hi/seg_1.ts ; out/master.m3u8 -> hls/master.m3u8 ; now.json stays at root
    if rel.endswith(".json"):
        return PREFIX + rel
    return PREFIX + "hls/" + rel


def put(rel):
    path = os.path.join(OUT_DIR, rel)
    ctype, cache = TYPES[os.path.splitext(rel)[1]]
    with open(path, "rb") as f:
        s3.put_object(Bucket=BUCKET, Key=key_for(rel), Body=f.read(), ContentType=ctype, CacheControl=cache)


def main():
    sent = {}  # rel path of segment -> time uploaded
    mtimes = {}
    while True:
        try:
            files = []
            for root, _, names in os.walk(OUT_DIR):
                for n in names:
                    if n.endswith(".tmp"):
                        continue
                    rel = os.path.relpath(os.path.join(root, n), OUT_DIR).replace(os.sep, "/")
                    if os.path.splitext(rel)[1] in TYPES:
                        files.append(rel)
            segs = sorted(f for f in files if f.endswith(".ts") and f not in sent)
            for rel in segs:
                put(rel); sent[rel] = time.time()
            for rel in sorted(f for f in files if not f.endswith(".ts")):
                m = os.path.getmtime(os.path.join(OUT_DIR, rel))
                if mtimes.get(rel) != m:
                    put(rel); mtimes[rel] = m
            old = [r for r, t in sent.items() if time.time() - t > KEEP_SECONDS]
            for i in range(0, len(old), 500):
                batch = old[i:i + 500]
                s3.delete_objects(Bucket=BUCKET, Delete={"Objects": [{"Key": key_for(r)} for r in batch]})
                for r in batch:
                    sent.pop(r, None)
        except FileNotFoundError:
            pass  # a segment was rotated away between listing and upload
        except Exception as e:
            log("upload problem, will retry:", type(e).__name__)
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
