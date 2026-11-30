const format = new Intl.NumberFormat('en');
const xml = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
const number = value => Number.isSafeInteger(value) ? format.format(value) : '—';

function text(x, y, value, size = 14, fill = '#b7c1d3', weight = 400) {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}">${xml(value)}</text>`;
}

function metric(x, y, label, count) {
  return `<rect x="${x}" y="${y}" width="358" height="70" rx="8" fill="#111824"/>${text(x + 14, y + 23, label)}${text(x + 14, y + 53, number(count), 24, '#f5f8ff', 700)}`;
}

function chart(x, y, title, samples) {
  const data = samples ?? [];
  const range = Math.max(1, ...data.map(item => item.value ?? 0));
  const step = 320 / Math.max(data.length, 1);
  const bars = data.map(({ value }, index) => {
    const height = value === null ? 2 : Math.max(3, Math.round(value / range * 53));
    return `<rect x="${x + 15 + index * step}" y="${y + 88 - height}" width="${Math.max(2, step - 3)}" height="${height}" rx="1" fill="${value === null ? '#374359' : '#59d4a0'}"/>`;
  }).join('');
  const hasData = data.some(item => item.value !== null);
  return `<rect x="${x}" y="${y}" width="358" height="119" rx="8" fill="#111824"/>${text(x + 14, y + 23, title, 14, '#f5f8ff', 650)}
    ${bars}${hasData ? text(x + 278, y + 23, `Peak ${number(range)}`, 11) : text(x + 14, y + 56, 'No public data for this window', 13)}
    ${data.length ? text(x + 15, y + 106, data[0].label, 11) + text(x + 262, y + 106, data.at(-1).label, 11) : ''}`;
}

export function badge(totals, ttl) {
  const { pageViews, visits, breakdowns = {}, daily, hourly } = totals ?? {};
  const devices = new Map(breakdowns['Device type']?.map(({ label, visits }) => [label, visits]));
  const categories = ['Device type', 'Operating system', 'Browser', 'Country', 'Referrer'];
  const rows = categories.map((label, index) => {
    const y = 401 + index * 30;
    const values = breakdowns[label]?.map(item => `${item.label} ${number(item.visits)}`).join('  ·  ');
    return `${text(34, y, label, 14, '#f5f8ff', 650)}${text(183, y, values || 'No public data', 13)}`;
  }).join('');
  const accessibleName = totals ? `Punchly Community Statistics. ${number(visits)} visits and ${number(pageViews)} page views over seven days.` :
    'Punchly Community Statistics. Traffic data is temporarily unavailable.';

  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="780" height="579" viewBox="0 0 780 579" role="img" aria-label="${xml(accessibleName)}">
    <title>Punchly – Community Statistics</title>
    <rect x="1" y="1" width="778" height="577" rx="15" fill="#0b1018" stroke="#303b4d"/>
    <g font-family="system-ui, sans-serif">
      ${text(24, 34, 'Punchly – Community Statistics', 20, '#f5f8ff', 750)}
      <rect x="645" y="15" width="110" height="26" rx="13" fill="#173b2f"/>
      ${text(661, 33, 'Last 7 days', 12, '#80ebbc', 650)}
      ${metric(24, 54, 'Total visits', visits)}${metric(398, 54, 'Page views', pageViews)}
      ${metric(24, 133, 'Mobile visits', devices.get('Mobile'))}${metric(398, 133, 'Desktop visits', devices.get('Desktop'))}
      ${text(24, 231, 'Traffic over time', 16, '#f5f8ff', 700)}
      ${chart(24, 243, 'Daily page views · UTC', daily)}${chart(398, 243, 'Hourly page views · UTC', hourly)}
      ${text(24, 381, 'Top groups by visits', 16, '#f5f8ff', 700)}
      ${rows}
      ${text(24, 546, 'Unique visitors · Unavailable from Cloudflare Web Analytics', 13)}
      ${text(24, 565, 'Cloudflare Web Analytics · Small groups are hidden', 11)}
    </g>
  </svg>`, { headers: {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': totals ? `public, max-age=${ttl}` : 'no-store',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff'
  } });
}
