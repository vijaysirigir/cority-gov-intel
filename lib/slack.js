export async function sendSlack(text) {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return false;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    return true;
  } catch (e) {
    console.error('Slack error', e);
    return false;
  }
}

export function buildSlackText(summary, sheetlessUrl) {
  const { added, duplicates, awards, total, top, scanStamp, errors } = summary;
  const lines = [];
  lines.push(`*GovCon Scanner — SAM.gov pull complete* (${scanStamp})`);
  lines.push(`• *${added}* new EHSQ opportunit${added === 1 ? 'y' : 'ies'}  •  *${duplicates}* duplicate(s) skipped  •  *${awards}* with award $`);
  lines.push(`• Database now holds *${total}* total records`);
  if (top && top.length) {
    lines.push('*Top picks:*');
    top.slice(0, 5).forEach((t, i) => {
      const tail = (t.amount != null) ? `  ($${Number(t.amount).toLocaleString()})` : '';
      const link = t.link ? `<${t.link}|${(t.title || '').slice(0, 80)}>` : (t.title || '').slice(0, 80);
      lines.push(`${i + 1}. ${link}${tail}`);
    });
  } else {
    lines.push('_No new matching opportunities._');
  }
  if (errors && errors.length) lines.push(`:warning: API issues: ${errors.join(' ; ')}`);
  if (sheetlessUrl) lines.push(`<${sheetlessUrl}|Open the dashboard>`);
  return lines.join('\n');
}
