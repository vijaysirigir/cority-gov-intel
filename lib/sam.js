import { API_BASE } from './config.js';

// MM/dd/yyyy in UTC
function fmtDate(d) {
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${m}/${day}/${d.getUTCFullYear()}`;
}

export function dateWindow(lookbackDays) {
  const today = new Date();
  const from = new Date(today.getTime() - lookbackDays * 864e5);
  return { postedFrom: fmtDate(from), postedTo: fmtDate(today) };
}

// Pull all opportunities for one NAICS code, paginated.
export async function fetchByNaics(naics, postedFrom, postedTo, apiKey, maxPages) {
  let out = [];
  const limit = 1000;
  for (let page = 0; page < maxPages; page++) {
    const url = `${API_BASE}?api_key=${encodeURIComponent(apiKey)}` +
      `&postedFrom=${encodeURIComponent(postedFrom)}&postedTo=${encodeURIComponent(postedTo)}` +
      `&ncode=${encodeURIComponent(naics)}&limit=${limit}&offset=${page * limit}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      const body = await resp.text();
      throw new Error(`HTTP ${resp.status} ${body.slice(0, 160)}`);
    }
    const data = await resp.json();
    const batch = data.opportunitiesData || [];
    out = out.concat(batch);
    if ((page + 1) * limit >= (data.totalRecords || 0) || batch.length === 0) break;
    await new Promise(r => setTimeout(r, 350));
  }
  return out;
}

// ---- field extractors (mirror the Apps Script version) ----
export function parseAgency(fp) {
  if (!fp) return { dept: '', office: '' };
  const parts = String(fp).split('.');
  return { dept: parts[0] || '', office: parts[parts.length - 1] || '' };
}
export function awardInfo(r) {
  const a = r.award;
  if (!a) return { amount: null, awardee: '', location: '', number: '', date: null };
  let amount = null;
  if (a.amount != null && a.amount !== '') {
    const n = Number(String(a.amount).replace(/[^0-9.\-]/g, ''));
    amount = isNaN(n) ? null : n;
  }
  let name = '', loc = '';
  if (a.awardee) {
    name = a.awardee.name || '';
    const L = a.awardee.location || {};
    loc = [L.city?.name, L.state?.code || L.state?.name, L.zip, L.country?.code || L.country?.name]
      .filter(Boolean).join(', ');
  }
  return { amount, awardee: name, location: loc, number: a.number || '', date: a.date || null };
}
export function contactInfo(r) {
  const list = r.pointOfContact || [];
  if (!list.length) return { name: '', email: '', phone: '' };
  const p = list.find(c => (c.type || '').toLowerCase() === 'primary') || list[0];
  return { name: p.fullName || '', email: p.email || '', phone: p.phone || '' };
}
export function placeOfPerformance(r) {
  const p = r.placeOfPerformance; if (!p) return '';
  return [p.city?.name, p.state?.code || p.state?.name, p.zip, p.country?.code || p.country?.name]
    .filter(Boolean).join(', ');
}
export function daysUntil(deadline) {
  if (!deadline) return null;
  const t = new Date(deadline).getTime();
  if (isNaN(t)) return null;
  return Math.round((t - Date.now()) / 864e5);
}
export function relevance(r, keywords) {
  const hay = `${r.title || ''} ${r.fullParentPathName || ''} ${typeof r.description === 'string' ? r.description : ''}`.toLowerCase();
  const matched = keywords.filter(k => k && hay.indexOf(k) !== -1);
  return { score: matched.length, matched };
}
