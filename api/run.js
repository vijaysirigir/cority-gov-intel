import { runScan } from '../lib/scan.js';

// Allow long-running SAM.gov pulls (Vercel Hobby max = 60s).
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const cronSecret = process.env.CRON_SECRET;
  const appPw = process.env.APP_PASSWORD;

  if (req.method === 'GET') {
    // Daily Vercel Cron. If CRON_SECRET is set, Vercel sends it as a Bearer token.
    if (cronSecret && req.headers['authorization'] !== `Bearer ${cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  } else if (req.method === 'POST') {
    // UI-triggered run. Optional shared app password.
    if (appPw && (req.headers['x-app-key'] || '') !== appPw) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  } else {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = req.method === 'POST'
      ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}))
      : {};
    const result = await runScan(body);
    return res.status(result.error ? 500 : 200).json(result);
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
