// A stand-in for GitHub's sign-in, for tests only. Set who is "signed in at GitHub" with setPerson().
import { createServer } from "node:http";

let person = { id: 1, login: "demo", email: "demo@example.com", verified: true };
let deny = false;
const people = new Map();
let n = 0;

export function setPerson(p) {
  person = { verified: true, login: `demo${p.id}`, ...p };
  deny = false;
}
export function setDeny() {
  deny = true;
}

const json = (res, data) => {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
};

export function startMockGithub(port = 9999) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/login/oauth/authorize") {
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("state", url.searchParams.get("state"));
      if (deny) {
        back.searchParams.set("error", "access_denied");
        back.searchParams.set("error_description", "The user has denied your application access.");
      } else {
        const code = `c${++n}`;
        people.set(code, person);
        back.searchParams.set("code", code);
      }
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/login/oauth/access_token") {
      let body = "";
      req.on("data", (d) => (body += d));
      return req.on("end", () => json(res, { access_token: new URLSearchParams(body).get("code") || JSON.parse(body || "{}").code, token_type: "bearer", scope: "user:email" }));
    }
    const p = people.get((req.headers.authorization ?? "").replace(/^(bearer|token) /i, ""));
    if (p && url.pathname === "/api/v3/user") return json(res, { id: p.id, login: p.login, name: "Demo Person", avatar_url: "https://example.com/a.png", email: null });
    if (p && url.pathname === "/api/v3/user/emails") return json(res, p.email ? [{ email: p.email, primary: true, verified: p.verified }] : []);
    res.writeHead(404);
    res.end();
  });
  return new Promise((ok) => server.listen(port, "0.0.0.0", () => ok(server)));
}
