/**
 * Vercel Serverless Function — sağlık/liveness ucu.
 *
 * Auth yok, PII yok, yapılandırma sızıntısı yok: dış uptime izlemesi
 * (örn. UptimeRobot) ve operatör sondası yalnız "ayakta mı" sorusunu
 * sorar. `uptime`, fonksiyon örneğinin çalıştığı saniye sayısıdır
 * (serverless'ta örnek ömrü kadardır; süreç sağlığının göstergesidir).
 *
 * Yanıt önbelleklenemez: `no-store` (izleme her seferinde taze örnek
 * görsün). Üretim dalı `api/health.js`'i `npm run build:api` üretir;
 * kaynak `server/api` altında yaşar (diğer uçlarla aynı desen).
 */
export default async function handler(req: any, res: any) {
  if (req?.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.status(200).json({
    ok: true,
    ts: new Date().toISOString(),
    uptime: process.uptime(),
  });
}
