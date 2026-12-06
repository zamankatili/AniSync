/**
 * Vercel Serverless Function — ziyaretçinin kaba coğrafyası (ülke/bölge).
 *
 * Vercel kenarı her isteğe `x-vercel-ip-country` ve
 * `x-vercel-ip-country-region` başlıkları ekler. Bu uç nokta YALNIZCA
 * doğrulanmış ülke/bölge kodlarını döndürür; IP adresi yanıta da
 * kayda da girmez. Uç nokta bulunamazsa istemci yalnızca zaman
 * damgasıyla ziyaret yazar (eski davranışa düşüş).
 *
 * Yanıt kullanıcıya özel olduğundan önbelleklenemez: `private, no-store`.
 */
import { parseGeoHeaders } from '../../src/lib/visitGeo';

export default async function handler(req: any, res: any) {
  if (req?.method && req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const geo = parseGeoHeaders(req?.headers);

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.status(200).json(geo);
}
