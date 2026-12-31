/** Vercel Serverless Function — Gemini anime önerileri (server.ts ile aynı çekirdek). */
import { handleAiRecommendations } from '../../src/lib/geminiEndpoints';
import { guardApiRequest, handleApiPreflight } from '../../src/lib/apiGuard';
import { RATE_LIMITS } from '../../src/lib/rateLimit';

export default async function handler(req: any, res: any) {
  if (handleApiPreflight(req, res)) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const auth = await guardApiRequest(req, res, RATE_LIMITS['ai-recommendations']);
  if (!auth) return;
  const r = await handleAiRecommendations(req.body, (req.headers ?? {}) as Record<string, unknown>, auth);
  res.setHeader('Cache-Control', 'no-store');
  res.status(r.status).json(r.body);
}
