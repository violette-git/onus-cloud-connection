# Built from the repo root: docker build -f onus-live/Dockerfile .
FROM node:22-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates tini && rm -rf /var/lib/apt/lists/*
WORKDIR /station
COPY onus-live/station/package.json onus-live/station/package-lock.json ./
RUN npm ci --omit=dev
COPY onus-live/station/station.mjs ./
COPY onus-live/station/src ./src
COPY public/deck-files/showclock.js ./rules/showclock.cjs
RUN mkdir -p /data && chown node /data
USER node
ENV STATION_DATA=/data PORT=8080
EXPOSE 8080
ENTRYPOINT ["tini", "--"]
CMD ["node", "station.mjs"]
