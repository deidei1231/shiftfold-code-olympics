export const MAX_EVENTS = 250;
export const MAX_INPUT = 140_000;

const stamp = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?(Z|([+-])(\d\d):(\d\d))$/u;
const zoneName = /^(?:UTC|[A-Za-z][A-Za-z0-9_+.-]*(?:\/[A-Za-z0-9_+.-]+)+)$/u;

export function parseInstant(value) {
  const fail = (message) => { throw new RangeError(message); };
  const m = typeof value === 'string' && stamp.exec(value);
  // JavaScript's $ permits a terminal newline; require the whole string.
  if (!m || m[0] !== value) fail('Use YYYY-MM-DDTHH:mm[:ss[.sss]] followed by Z or ±HH:mm.');
  const [, y, mo, d, h, mi, s = '00', frac = '', tz, sign, oh = '0', om = '0'] = m;
  if (+y < 1900 || +y > 2099 || +mo < 1 || +mo > 12 || +d < 1 ||
      +h > 23 || +mi > 59 || +s > 59) fail('Date or time fields are out of range (years 1900–2099).');
  if (+oh > 14 || +om > 59 || (+oh === 14 && +om) || tz === '-00:00') fail('Use a known offset no larger than ±14:00.');
  const civil = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s, Number(frac.padEnd(3, '0')));
  if (new Date(civil).getUTCDate() !== +d) fail('That calendar date does not exist.');
  return civil - (sign === '-' ? -1 : 1) * (+oh * 60 + +om) * 60_000;
}

export function makeProjector(zone) {
  if (typeof zone !== 'string' || zone.length > 100 || !zoneName.test(zone))
    throw new RangeError('Use an IANA time zone name such as Australia/Sydney or UTC.');
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, calendar: 'iso8601', numberingSystem: 'latn',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
      minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23'
    });
  } catch {
    throw new RangeError('That IANA time zone is not available in this browser or Node runtime.');
  }
  return (instant) => {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(p => [p.type, p.value]));
    const {year, month, day, hour, minute, second, fractionalSecond} = parts;
    const wall = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second, +fractionalSecond);
    const offsetMs = wall - instant;
    const absolute = Math.abs(offsetMs / 1000);
    const pad = x => String(x).padStart(2, '0');
    const offset = (offsetMs < 0 ? '−' : '+') + pad(Math.floor(absolute / 3600)) + ':' +
      pad(Math.floor(absolute / 60) % 60) + (absolute % 60 ? ':' + pad(absolute % 60) : '');
    return {wall, offsetMs, offset, local: year + '-' + month + '-' + day + ' ' + hour + ':' + minute + ':' + second +
      (fractionalSecond === '000' ? '' : '.' + fractionalSecond)};
  };
}

export const SAMPLE = [
  {id: 'seen', at: '2027-04-03T16:05:00Z', label: 'Handoff acknowledged'},
  {id: 'sent', at: '2027-04-03T15:50:00Z', label: 'Handoff started'}
];

export function buildTimeline(raw, zone) {
  const invalid = (...errors) => ({rows: [], errors});
  if (typeof raw !== 'string' || raw.length > MAX_INPUT) return invalid('Input must be text no longer than 140,000 characters.');
  let project, data;
  try { project = makeProjector(zone); }
  catch (e) { return invalid(e.message); }
  try { data = JSON.parse(raw); }
  catch { return invalid('The input is not valid JSON. Check separators, double quotes, and trailing commas.'); }
  if (!Array.isArray(data) || !data.length || data.length > MAX_EVENTS)
    return invalid('Provide an array of 1 to 250 events.');
  const errors = [], seen = new Map(), valid = [];
  data.forEach((item, inputIndex) => {
    const row = 'Event ' + (inputIndex + 1) + ': ';
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(row + 'expected an object.'); return;
    }
    const {id, label, at} = item;
    const before = errors.length;
    if (typeof id !== 'string' || !id.trim() || id.length > 80 || id !== id.trim())
      errors.push(row + 'id must be 1–80 characters with no leading or trailing whitespace.');
    else if (seen.has(id)) errors.push(row + 'duplicate id, first seen in event ' + seen.get(id) + '.');
    else seen.set(id, inputIndex + 1);
    if (typeof label !== 'string' || !label.trim() || label.length > 160)
      errors.push(row + 'label must be non-empty and at most 160 characters.');
    let instant;
    try { instant = parseInstant(at); }
    catch (e) { errors.push(row + e.message); }
    if (errors.length === before) valid.push({id, at, label, instant, inputIndex});
  });
  if (errors.length) return invalid(...errors);
  valid.sort((a, b) => a.instant - b.instant || a.inputIndex - b.inputIndex);
  const rows = [];
  for (const event of valid) {
    const projected = project(event.instant);
    const prior = rows.at(-1);
    const elapsedMs = prior ? event.instant - prior.instant : null;
    const wallDeltaMs = prior ? projected.wall - prior.wall : null;
    const offsetDeltaMs = prior ? projected.offsetMs - prior.offsetMs : null;
    rows.push({...event, ...projected, utc: new Date(event.instant).toISOString(),
      elapsedMs, wallDeltaMs, offsetDeltaMs,
      relation: !prior ? 'start' : wallDeltaMs < 0 ? 'reversed' :
        offsetDeltaMs < 0 ? 'fold' : offsetDeltaMs > 0 ? 'gap' : 'steady'});
  }
  return {rows, errors};
}

export function formatDuration(ms) {
  if (ms === null) return '—';
  const sign = ms < 0 ? '−' : '+';
  const abs = Math.abs(ms);
  const parts = [[86_400_000,'d'],[3_600_000,'h'],[60_000,'m'],[1000,'s'],[1,'ms']]
    .map(([unit, label], i, all) => (i ? Math.floor(abs % all[i-1][0] / unit) : Math.floor(abs / unit)) + label)
    .filter(x => !x.startsWith('0'));
  return parts.length ? sign + parts.join(' ') : '0s';
}
