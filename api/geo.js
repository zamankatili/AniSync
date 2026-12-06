// src/lib/visitGeo.ts
var COUNTRY_PATTERN = /^[A-Z]{2}$/;
var REGION_PATTERN = /^[A-Z0-9-]{1,24}$/;
var normalizeCountryCode = (value) => {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  if (!COUNTRY_PATTERN.test(code)) return null;
  if (code === "XX") return null;
  return code;
};
var normalizeRegionCode = (value) => {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return REGION_PATTERN.test(code) ? code : null;
};
var headerValue = (headers, name) => {
  const raw = headers?.[name];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === "string" ? raw : void 0;
};
var parseGeoHeaders = (headers) => {
  const country = normalizeCountryCode(headerValue(headers, "x-vercel-ip-country"));
  const region = country ? normalizeRegionCode(headerValue(headers, "x-vercel-ip-country-region")) : null;
  return { country, region };
};

// server/api/geo.ts
async function handler(req, res) {
  if (req?.method && req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const geo = parseGeoHeaders(req?.headers);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  return res.status(200).json(geo);
}
export {
  handler as default
};
