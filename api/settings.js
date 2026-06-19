import { getSettings } from '../lib/scan.js';

export default async function handler(req, res) {
  try {
    return res.status(200).json(await getSettings());
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
