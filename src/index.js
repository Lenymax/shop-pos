import { neon } from "@neondatabase/serverless";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, service: "dukapulse-api" });
    }

    if (url.pathname === "/api/sync" && request.method === "POST") {
      if (!env.DATABASE_URL) {
        return Response.json({ ok: false, error: "DATABASE_URL not configured" }, { status: 500 });
      }
      const sql = neon(env.DATABASE_URL);
      const body = await request.json();

      // Example check query against Neon Postgres
      const rows = await sql`SELECT NOW() AS server_time`;
      return Response.json({ ok: true, action: body.action || "ping", serverTime: rows[0].server_time });
    }

    return new Response("Not found", { status: 404 });
  }
};
