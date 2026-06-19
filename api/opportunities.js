import { db } from '../lib/supabase.js';

// Recent opportunities for the dashboard table.
export default async function handler(req, res) {
  try {
    const supa = db();
    const { data, error } = await supa.from('opportunities')
      .select('notice_id,title,department,notice_type,naics,response_deadline,days_until_due,award_amount,awardee,relevance_score,sam_link,posted_date')
      .order('first_seen', { ascending: false })
      .limit(100);
    if (error) throw error;
    return res.status(200).json({ rows: data || [] });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
