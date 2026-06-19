import { db } from './supabase.js';
import { ENV_NAICS, SOFTWARE_NAICS, KEYWORDS, ALLOWED_NOTICE_TYPES, DEFAULTS } from './config.js';
import {
  dateWindow, fetchByNaics, parseAgency, awardInfo, contactInfo,
  placeOfPerformance, daysUntil, relevance
} from './sam.js';
import { sendSlack, buildSlackText } from './slack.js';
import { sendNewsletter } from './email.js';

function splitList(s) {
  return String(s || '').split(/[,\n;]+/).map(x => x.trim()).filter(Boolean);
}
function normalizeList(x) {
  if (!x) return [];
  if (Array.isArray(x)) return x.map(v => String(v).trim()).filter(Boolean);
  return splitList(x);
}
function rank(recs, topN) {
  const futureMs = s => { if (!s) return 0; const t = new Date(s).getTime(); return (isNaN(t) || t < Date.now()) ? 0 : t; };
  return recs.slice().sort((a, b) => {
    if (b._score !== a._score) return b._score - a._score;
    const da = futureMs(a.responseDeadLine), db2 = futureMs(b.responseDeadLine);
    if (da && db2) return da - db2; if (da) return -1; if (db2) return 1; return 0;
  }).slice(0, topN);
}

export async function getSettings() {
  const supa = db();
  let s = {};
  try { const { data } = await supa.from('settings').select('*').eq('id', 1).single(); s = data || {}; } catch (e) {}
  let total = 0;
  try { const { count } = await supa.from('opportunities').select('*', { count: 'exact', head: true }); total = count || 0; } catch (e) {}
  return {
    keywords: s.keywords || KEYWORDS.join(', '),
    naics: s.naics || ENV_NAICS.join(', '),
    lookbackDays: s.lookback_days || DEFAULTS.lookback_days,
    mode: s.mode || DEFAULTS.mode,
    recipients: s.recipients || '',
    hasApiKey: !!process.env.SAM_API_KEY,
    hasSlack: !!process.env.SLACK_WEBHOOK_URL,
    hasEmail: !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM),
    totalRecords: total
  };
}

export async function runScan(opts = {}) {
  if (!process.env.SAM_API_KEY) return { error: 'SAM_API_KEY env var not set in Vercel.' };
  const supa = db();
  const apiKey = process.env.SAM_API_KEY;

  let s = {};
  try { const { data } = await supa.from('settings').select('*').eq('id', 1).single(); s = data || {}; } catch (e) {}

  const lookbackDays = Number(opts.lookbackDays) || s.lookback_days || DEFAULTS.lookback_days;
  const mode = (opts.mode || s.mode || DEFAULTS.mode);
  const recipients = (opts.recipients != null && opts.recipients !== '') ? opts.recipients : (s.recipients || '');
  const maxPages = s.max_pages_per_naics || DEFAULTS.max_pages_per_naics;

  const optKw = normalizeList(opts.keywords);
  const keywords = (optKw.length ? optKw : splitList(s.keywords || KEYWORDS.join(', '))).map(k => k.toLowerCase());

  const optN = normalizeList(opts.naics);
  let envNaics, softwareNaics;
  if (optN.length) { envNaics = optN.map(String); softwareNaics = []; }
  else if (s.naics) { envNaics = splitList(s.naics); softwareNaics = []; }
  else { envNaics = ENV_NAICS; softwareNaics = SOFTWARE_NAICS; }

  if (opts.saveDefaults) {
    await supa.from('settings').upsert({
      id: 1,
      keywords: optKw.length ? optKw.join(', ') : (s.keywords || KEYWORDS.join(', ')),
      naics: optN.length ? optN.join(', ') : (s.naics || ''),
      lookback_days: lookbackDays, recipients, mode, updated_at: new Date().toISOString()
    });
  }

  const { postedFrom, postedTo } = dateWindow(lookbackDays);
  const collected = {}; const errors = [];
  for (const naics of [...envNaics, ...softwareNaics]) {
    try {
      const recs = await fetchByNaics(naics, postedFrom, postedTo, apiKey, maxPages);
      for (const r of recs) if (r?.noticeId && !collected[r.noticeId]) collected[r.noticeId] = r;
    } catch (e) { errors.push(`${naics}: ${e.message}`); }
  }

  const candidates = [];
  for (const id of Object.keys(collected)) {
    const r = collected[id];
    if (!ALLOWED_NOTICE_TYPES.includes(r.type) && !ALLOWED_NOTICE_TYPES.includes(r.baseType)) continue;
    const rel = relevance(r, keywords);
    const isEnv = envNaics.includes(String(r.naicsCode));
    if (isEnv || rel.score > 0) { r._score = rel.score + (isEnv ? 1 : 0); r._matched = rel.matched.join(', '); candidates.push(r); }
  }

  // de-dupe against DB
  const ids = candidates.map(c => c.noticeId);
  const existing = new Set();
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const { data } = await supa.from('opportunities').select('notice_id').in('notice_id', chunk);
    (data || []).forEach(x => existing.add(x.notice_id));
  }

  const scanStamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const newRows = [], dupRows = [], newRecords = [];
  for (const r of candidates) {
    if (existing.has(r.noticeId)) {
      dupRows.push({ notice_id: r.noticeId, title: r.title, reason: 'Already in DB', posted_date: r.postedDate || null });
      continue;
    }
    existing.add(r.noticeId);
    newRecords.push(r);
    const ag = parseAgency(r.fullParentPathName), aw = awardInfo(r), poc = contactInfo(r);
    newRows.push({
      notice_id: r.noticeId, title: r.title || '', notice_type: r.type || r.baseType || '',
      department: ag.dept, office: ag.office, naics: r.naicsCode || '', psc: r.classificationCode || '',
      set_aside: r.typeOfSetAsideDescription || '', posted_date: r.postedDate || null,
      response_deadline: r.responseDeadLine || null, days_until_due: daysUntil(r.responseDeadLine),
      active: r.active || '', award_amount: aw.amount, awardee: aw.awardee, awardee_location: aw.location,
      award_number: aw.number, award_date: aw.date, place_of_performance: placeOfPerformance(r),
      contact_name: poc.name, contact_email: poc.email, contact_phone: poc.phone,
      relevance_score: r._score, matched_keywords: r._matched, sam_link: r.uiLink || '',
      description_link: (typeof r.description === 'string' ? r.description : ''), status: 'New'
    });
  }

  if (newRows.length) {
    const { error } = await supa.from('opportunities').insert(newRows);
    if (error) errors.push('insert: ' + error.message);
  }
  if (dupRows.length) await supa.from('dedup_log').insert(dupRows);

  const topN = rank(newRecords, s.top_n || DEFAULTS.top_n).map((r, i) => {
    const aw = awardInfo(r), ag = parseAgency(r.fullParentPathName);
    return {
      rank: i + 1, title: r.title || '(no title)', agency: ag.dept, type: r.type || r.baseType || '',
      naics: r.naicsCode || '', set_aside: r.typeOfSetAsideDescription || '',
      deadline: r.responseDeadLine || '', daysUntil: daysUntil(r.responseDeadLine),
      amount: aw.amount, awardee: aw.awardee, matched: r._matched, link: r.uiLink || ''
    };
  });

  let total = 0;
  try { const { count } = await supa.from('opportunities').select('*', { count: 'exact', head: true }); total = count || 0; } catch (e) {}
  const awards = newRecords.filter(r => awardInfo(r).amount != null).length;
  const summary = { added: newRows.length, duplicates: dupRows.length, awards, total, top: topN, scanStamp, errors };

  let emailed = false;
  if (mode === 'send') emailed = await sendNewsletter(topN, { recipients }, scanStamp);
  const slacked = await sendSlack(buildSlackText(summary, process.env.PUBLIC_URL));

  try {
    await supa.from('runs').insert({
      new_added: newRows.length, duplicates: dupRows.length, awards, total,
      top_notice_ids: topN.map(t => t.title).join(' | ').slice(0, 500), notes: errors.join(' ; ')
    });
  } catch (e) {}

  return { ok: true, ...summary, emailed, slacked };
}
