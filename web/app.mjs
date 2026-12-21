import {buildTimeline, formatDuration, SAMPLE} from '../timeline.mjs';
const $ = id => document.getElementById(id);
const node = (tag, value, name) => {
  const el = document.createElement(tag);
  if (name) el.className = name;
  if (value !== undefined) el.textContent = value;
  return el;
};
function render(focusErrors = false) {
  const zone = $('zone').value.trim();
  const {rows, errors} = buildTimeline($('events').value, zone);
  $('output').hidden = Boolean(errors.length);
  $('errors').hidden = !errors.length;
  $('error-list').replaceChildren();
  $('rows').replaceChildren();
  if (errors.length) {
    $('status').textContent = 'No timeline generated.';
    const visible = errors.slice(0, 20);
    if (visible.length < errors.length) visible.push('… and ' + (errors.length - visible.length) + ' more.');
    $('error-list').append(...visible.map(e => node('li', e)));
    if (focusErrors) $('errors').focus();
    return;
  }
  const first = rows[0], last = rows.at(-1);
  const changed = rows.filter(r => r.offsetDeltaMs).length;
  $('status').textContent = rows.length + ' ' + (rows.length === 1 ? 'event' : 'events') + ' in actual order · ' + zone;
  $('elapsed').textContent = formatDuration(last.instant - first.instant);
  $('wall').textContent = formatDuration(last.wall - first.wall);
  $('change-note').textContent = changed ? 'UTC offset differs between ' + changed + ' pair' + (changed === 1 ? '' : 's') + ' of adjacent observations.' :
    'No UTC offset difference between adjacent observations.';
  const notes = {reversed:'Local clock went backwards', fold:'UTC offset decreased', gap:'UTC offset increased'};
  for (const row of rows) {
    const li = node('li');
    li.append(node('h3', row.label), node('p', 'ID: ' + row.id, 'event-id'));
    const stamps = node('dl');
    for (const [name, value] of [['Local', row.local + '  UTC' + row.offset], ['UTC', row.utc],
      ['Since previous', formatDuration(row.elapsedMs)], ['Wall movement', formatDuration(row.wallDeltaMs)]])
      stamps.append(node('dt', name), node('dd', value));
    li.append(stamps);
    if (notes[row.relation]) li.append(node('p', notes[row.relation] + ' (' + formatDuration(row.offsetDeltaMs) + ' offset)', 'signal'));
    $('rows').append(li);
  }
}
function loadExample() {
  $('zone').value = 'Australia/Sydney';
  $('events').value = JSON.stringify(SAMPLE, null, 2);
  render();
}
$('timeline-form').addEventListener('submit', event => { event.preventDefault(); render(true); });
$('sample').addEventListener('click', loadExample);
loadExample();
