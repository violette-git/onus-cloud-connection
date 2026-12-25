/** Test entry for scripts/chat-live-test.mjs: the real chat routes with a stand-in database and Discord. */
import { handleChat, startLive, syncAllRooms, type ChatEnv } from "../src/chat/routes";
interface TestEnv extends ChatEnv {
  SUPABASE_URL: string;
  DISCORD_API: string;
}
export default {
  async fetch(request: Request, env: TestEnv): Promise<Response> {
    const cfg = { supabaseUrl: env.SUPABASE_URL, supabaseKey: "sb_publishable_demo", discordApi: env.DISCORD_API };
    const f: typeof fetch = (i, init) => fetch(i, init);
    if (new URL(request.url).pathname === "/tick") return Response.json({ live: await startLive(env, cfg), rooms: await syncAllRooms(env, cfg, f) });
    return handleChat(request, env, cfg, f);
  },
};
