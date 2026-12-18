FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir boto3==1.35.99
WORKDIR /app
COPY station.py uploader.py run.sh /app/
RUN chmod +x /app/run.sh
ENV OUT_DIR=/data/out CACHE_DIR=/data/cache PYTHONUNBUFFERED=1
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD python3 -c "import json,time,sys;d=json.load(open('/data/out/heartbeat.json'));sys.exit(0 if time.time()*1000-d['updated_ms']<60000 else 1)"
CMD ["/app/run.sh"]
