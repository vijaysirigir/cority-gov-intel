import { Resend } from 'resend';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function row(label, val) {
  return `<p style="margin:2px 0;color:#333;"><b>${label}:</b> ${esc(val)}</p>`;
}

// Sends the Top-N newsletter via Resend. Returns true if sent.
// Requires env: RESEND_API_KEY, MAIL_FROM. Recipient falls back to MAIL_TO.
export async function sendNewsletter(top, opts, scanStamp) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;            // e.g. "GovCon Scanner <govcon@yourdomain.com>"
  const to = (opts.recipients && opts.recipients.trim()) || process.env.MAIL_TO;
  if (!key || !from || !to) return false;        // email is optional
  if (!top || !top.length) return false;

  let html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:680px;">';
  html += '<h2 style="color:#0B2E52;margin-bottom:2px;">Cority GovCon Watch</h2>';
  html += `<p style="color:#666;margin-top:0;">Top ${top.length} new EHSQ-relevant federal opportunities &middot; ${esc(scanStamp)}</p><hr style="border:none;border-top:1px solid #ddd;">`;
  top.forEach((t, i) => {
    html += `<div style="margin:16px 0;"><h3 style="margin:0 0 4px;">${i + 1}. ${esc(t.title || '(no title)')}</h3>`;
    html += row('Agency', t.agency || '');
    html += row('Type', `${t.type || ''}  |  NAICS: ${t.naics || ''}  |  Set-aside: ${t.set_aside || 'None'}`);
    html += row('Response due', `${t.deadline || 'N/A'}${t.daysUntil != null ? `  (${t.daysUntil} days)` : ''}`);
    if (t.amount != null) html += row('Award value', `$${Number(t.amount).toLocaleString()}${t.awardee ? '  —  ' + t.awardee : ''}`);
    if (t.matched) html += `<p style="margin:2px 0;color:#0B5394;"><b>Why it matched:</b> ${esc(t.matched)}</p>`;
    if (t.link) html += `<p style="margin:6px 0;"><a href="${t.link}" style="color:#fff;background:#EE6B1E;padding:6px 12px;text-decoration:none;border-radius:4px;">View on SAM.gov</a></p>`;
    html += '</div><hr style="border:none;border-top:1px solid #eee;">';
  });
  html += '<p style="color:#999;font-size:12px;">Generated automatically by the Cority GovCon Scanner.</p></div>';

  try {
    const resend = new Resend(key);
    const subject = `GovCon Watch — Top ${top.length} EHSQ RFPs (${scanStamp.split(' ')[0]})`;
    await resend.emails.send({ from, to: to.split(',').map(s => s.trim()), subject, html });
    return true;
  } catch (e) {
    console.error('Resend error', e);
    return false;
  }
}
