// server/api/health.ts
async function handler(req, res) {
  if (req?.method && req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.status(200).json({
    ok: true,
    ts: (/* @__PURE__ */ new Date()).toISOString(),
    uptime: process.uptime()
  });
}
export {
  handler as default
};
