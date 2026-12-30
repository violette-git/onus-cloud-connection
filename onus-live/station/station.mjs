// Start the station. Settings come from station.config.json (or the file named in STATION_CONFIG), then the environment.
import fs from 'node:fs';
import { createStation } from './src/app.mjs';

const E = process.env, file = E.STATION_CONFIG || 'station.config.json';
const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const set = (k, v) => { if (v !== undefined && v !== '') cfg[k] = v; }, num = (v) => (v ? Number(v) : undefined);
set('port', num(E.PORT)); set('dataDir', E.STATION_DATA); set('ffmpeg', E.FFMPEG); set('scheduleFile', E.STATION_SCHEDULE); set('delaySec', num(E.STATION_DELAY_SEC)); set('leadMs', num(E.STATION_LEAD_MS));
set('adminToken', E.STATION_ADMIN_TOKEN); if (E.STATION_ORIGINS) cfg.origins = E.STATION_ORIGINS.split(',').map((s) => s.trim());
if (E.S3_ENDPOINT) cfg.sink = { kind: 's3', endpoint: E.S3_ENDPOINT, bucket: E.S3_BUCKET, accessKeyId: E.S3_ACCESS_KEY_ID, secret: E.S3_SECRET_ACCESS_KEY, prefix: E.S3_PREFIX || '' };
if (cfg.scheduleModule) cfg.schedule = (await import(new URL(cfg.scheduleModule, 'file://' + process.cwd() + '/').href)).default;
if (E.SINK_URL) cfg.sink = { kind: 'worker', url: E.SINK_URL, token: E.STATION_ADMIN_TOKEN };
if (E.ONUS_SUPABASE_URL) { const { onusSchedule } = await import('./src/onus-songs.mjs'); cfg.schedule = onusSchedule({ supabaseUrl: E.ONUS_SUPABASE_URL, publishableKey: E.ONUS_PUBLISHABLE_KEY, site: E.ONUS_SITE || undefined, channel: 'onus', log: (l, m) => console.log(l, m) }); cfg.channel = 'onus'; await cfg.schedule.start(); }
if (E.STATION_TRUST_PROXY === '1') cfg.trustProxy = true;
const st = await createStation(cfg); await st.start();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { setTimeout(() => process.exit(1), 9000).unref(); st.stop().then(() => process.exit(0)); });
