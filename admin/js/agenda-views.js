/**
 * Agenda views. Every function takes data and returns HTML; agenda.js owns
 * the state, the requests and the clicks.
 *
 * Clickable parts carry data attributes:
 *   data-event="id"            open that appointment
 *   data-go-day="YYYY-MM-DD"   show that day
 *   data-new="YYYY-MM-DD"      new appointment that day
 *   data-slots="YYYY-MM-DD"    time column: the click height is the hour
 */
import { escapeHtml } from '../../src/core/utils.js';

export const HOUR_HEIGHT = 64;
const MIN_EVENT_HEIGHT = 26;
const COLORS = ['violet', 'teal', 'amber', 'rose', 'sky'];
const LOCALE = 'es-ES';

// ── Dates ──────────────────────────────────────────────────────────────

export const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
export const startOfWeek = (date) => addDays(date, -((date.getDay() + 6) % 7));
export const isoDate = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-');
export const sameDay = (a, b) => isoDate(a) === isoDate(b);

/** The same day in another month, or that month's last day. */
export function addMonths(date, months) {
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0);
  return new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate()));
}

export function parseIsoDate(value) {
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

export function toMinutes(time) {
  const [hours, minutes] = String(time || '').split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
}

export function toTime(minutes) {
  const total = Math.max(0, Math.min(23 * 60 + 59, minutes));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function formatDate(date, options) {
  const text = date.toLocaleDateString(LOCALE, options);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const longDay = (date) => formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
export const monthName = (date) => formatDate(date, { month: 'long', year: 'numeric' });

/** All the days a month grid shows: whole weeks, Monday first. */
export function monthDays(date) {
  const first = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1));
  const last = addDays(startOfWeek(new Date(date.getFullYear(), date.getMonth() + 1, 0)), 6);
  return daysBetween(first, last);
}

export function daysBetween(first, last) {
  const days = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
}

// ── Events ─────────────────────────────────────────────────────────────

export function professionalColor(name, professionals) {
  return COLORS[Math.max(0, professionals.indexOf(name)) % COLORS.length];
}

const eventsOn = (events, day) => events.filter((event) => sameDay(event.date, day));
const colorClass = (event) => (event.isBlock ? 'is-block' : `is-${event.color}`);
const title = (event) => (event.isBlock ? (event.notes || 'Bloqueo') : (event.client || event.service));
const detail = (event) => (event.isBlock ? 'Bloqueo' : event.service);

function eventLabel(event) {
  return escapeHtml(`${event.start} a ${event.end}, ${title(event)}, ${detail(event)}, ${event.professional}`);
}

/** Puts events that overlap side by side. Adds column and columns to each. */
function layoutColumns(events) {
  const sorted = events
    .map((event) => ({ event, from: toMinutes(event.start), to: toMinutes(event.end) }))
    .filter((item) => item.from !== null && item.to !== null)
    // A very short event is drawn taller than it lasts, so it takes that room.
    .map((item) => ({ ...item, to: Math.max(item.to, item.from + (MIN_EVENT_HEIGHT / HOUR_HEIGHT) * 60) }))
    .sort((a, b) => a.from - b.from || b.to - a.to);

  let group = [];
  let columnEnds = [];
  const close = () => {
    group.forEach((item) => { item.columns = columnEnds.length; });
    group = [];
    columnEnds = [];
  };

  sorted.forEach((item) => {
    if (group.length && item.from >= Math.max(...columnEnds)) close();
    let column = columnEnds.findIndex((end) => end <= item.from);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = item.to;
    item.column = column;
    group.push(item);
  });
  close();
  return sorted;
}

/** Hours the time grid shows: 9 to 21, or more when something falls outside. */
export function visibleHours(events) {
  const starts = events.map((event) => toMinutes(event.start)).filter((value) => value !== null);
  const ends = events.map((event) => toMinutes(event.end)).filter((value) => value !== null);
  return {
    from: Math.floor(Math.min(9 * 60, ...starts) / 60),
    to: Math.ceil(Math.max(21 * 60, ...ends) / 60),
  };
}

// ── Day and week ───────────────────────────────────────────────────────

function timeEvent({ event, from, to, column, columns }, hours) {
  const top = ((from - hours.from * 60) / 60) * HOUR_HEIGHT;
  const height = ((to - from) / 60) * HOUR_HEIGHT - 2;
  const size = height < 40 ? 'is-short' : height < 58 ? 'is-medium' : '';
  return `
    <button type="button" class="cal-event ${colorClass(event)} ${size}" data-event="${event.id}"
      style="top:${top}px;height:${height}px;left:calc(${(column / columns) * 100}% + 2px);width:calc(${100 / columns}% - 4px)"
      aria-label="${eventLabel(event)}" title="${eventLabel(event)}">
      <span class="cal-event-title">${escapeHtml(title(event))}</span>
      <span class="cal-event-detail">${escapeHtml(detail(event))}</span>
      <span class="cal-event-time">${event.start} – ${event.end}</span>
    </button>`;
}

function closedBands(day, hours, workingHours) {
  const rule = workingHours[(day.getDay() + 6) % 7];
  if (!rule) return '';
  const start = hours.from * 60;
  const end = hours.to * 60;
  const open = rule.is_open ? toMinutes(rule.start_time) : null;
  const close = rule.is_open ? toMinutes(rule.end_time) : null;
  const bands = open === null || close === null ? [[start, end]] : [[start, open], [close, end]];
  return bands
    .filter(([from, to]) => to > from)
    .map(([from, to]) => `<div class="cal-closed" style="top:${((from - start) / 60) * HOUR_HEIGHT}px;height:${((to - from) / 60) * HOUR_HEIGHT}px"></div>`)
    .join('');
}

function nowLine(day, hours, now) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (!sameDay(day, now) || minutes < hours.from * 60 || minutes > hours.to * 60) return '';
  return `<div class="cal-now" style="top:${((minutes - hours.from * 60) / 60) * HOUR_HEIGHT}px"></div>`;
}

export function timeGrid({ days, events, workingHours, now }) {
  const hours = visibleHours(events);
  const count = hours.to - hours.from;
  const labels = Array.from({ length: count }, (_, i) => `<span>${toTime((hours.from + i) * 60)}</span>`).join('');

  const heads = days.map((day) => `
    <button type="button" class="cal-day-head ${sameDay(day, now) ? 'is-today' : ''}" data-go-day="${isoDate(day)}" aria-label="${longDay(day)}">
      <span>${formatDate(day, { weekday: 'short' })}</span><strong>${day.getDate()}</strong>
    </button>`).join('');

  const columns = days.map((day) => `
    <div class="cal-day ${sameDay(day, now) ? 'is-today' : ''}" data-slots="${isoDate(day)}" data-from-hour="${hours.from}">
      ${closedBands(day, hours, workingHours)}
      ${layoutColumns(eventsOn(events, day)).map((item) => timeEvent(item, hours)).join('')}
      ${nowLine(day, hours, now)}
    </div>`).join('');

  return `
    <div class="cal-time" style="--days:${days.length};--hours:${count};--hour-height:${HOUR_HEIGHT}px">
      <div class="cal-time-head"><span></span>${heads}</div>
      <div class="cal-time-body"><div class="cal-hours" aria-hidden="true">${labels}</div>${columns}</div>
    </div>`;
}

// ── Month ──────────────────────────────────────────────────────────────

export function monthGrid({ date, events, now }) {
  const maxVisible = 3;
  const days = monthDays(date);
  const heads = days.slice(0, 7).map((day) => `<span>${formatDate(day, { weekday: 'short' })}</span>`).join('');

  const cells = days.map((day) => {
    const list = eventsOn(events, day);
    const visible = list.length > maxVisible ? list.slice(0, maxVisible - 1) : list;
    const classes = [
      'cal-cell',
      day.getMonth() === date.getMonth() ? '' : 'is-outside',
      sameDay(day, now) ? 'is-today' : '',
    ].join(' ');
    return `
      <div class="${classes}" data-new="${isoDate(day)}">
        <button type="button" class="cal-cell-date" data-go-day="${isoDate(day)}" aria-label="${longDay(day)}, ${list.length} citas">${day.getDate()}</button>
        ${visible.map((event) => `
          <button type="button" class="cal-chip ${colorClass(event)}" data-event="${event.id}" title="${eventLabel(event)}" aria-label="${eventLabel(event)}">
            <span>${event.start}</span> ${escapeHtml(title(event))}
          </button>`).join('')}
        ${list.length > visible.length ? `<button type="button" class="cal-more" data-go-day="${isoDate(day)}">+${list.length - visible.length} más</button>` : ''}
      </div>`;
  }).join('');

  return `<div class="cal-month"><div class="cal-month-head" aria-hidden="true">${heads}</div><div class="cal-month-body">${cells}</div></div>`;
}

// ── Lists ──────────────────────────────────────────────────────────────

function eventCard(event, withDay = false) {
  const times = withDay
    ? `<strong>${formatDate(event.date, { weekday: 'short', day: 'numeric' })}</strong><span>${event.start}</span>`
    : `<strong>${event.start}</strong><span>${event.end}</span>`;
  const notes = !event.isBlock && event.notes ? `<span class="cal-card-notes">${escapeHtml(event.notes)}</span>` : '';
  return `
    <li>
      <button type="button" class="cal-card ${colorClass(event)}" data-event="${event.id}">
        <span class="cal-card-time">${times}</span>
        <span class="cal-card-bar" aria-hidden="true"></span>
        <span class="cal-card-main">
          <span class="cal-card-title">${escapeHtml(title(event))}</span>
          <span class="cal-card-detail">${escapeHtml(detail(event))} · ${escapeHtml(event.professional)}</span>
          ${notes}
        </span>
      </button>
    </li>`;
}

export function agendaList({ days, events }) {
  const groups = days
    .map((day) => ({ day, list: eventsOn(events, day) }))
    .filter((group) => group.list.length);
  if (!groups.length) return '<p class="cal-empty">No hay citas en los próximos 30 días.</p>';
  return `<div class="cal-list">${groups.map(({ day, list }) => `
    <section><h2>${longDay(day)}</h2><ul class="cal-cards">${list.map((event) => eventCard(event)).join('')}</ul></section>`).join('')}</div>`;
}

/** Phones: a week that opens to the month, and the chosen day as a list. */
export function phoneCalendar({ date, events, now, monthOpen }) {
  const days = monthOpen ? monthDays(date) : daysBetween(startOfWeek(date), addDays(startOfWeek(date), 6));
  const heads = days.slice(0, 7).map((day) => `<span aria-hidden="true">${formatDate(day, { weekday: 'short' })}</span>`).join('');

  const buttons = days.map((day) => {
    const list = eventsOn(events, day);
    const dots = [...new Set(list.map(colorClass))].slice(0, 3);
    const classes = [
      'cal-strip-day',
      sameDay(day, now) ? 'is-today' : '',
      monthOpen && day.getMonth() !== date.getMonth() ? 'is-outside' : '',
    ].join(' ');
    return `
      <button type="button" class="${classes}" data-go-day="${isoDate(day)}" aria-pressed="${sameDay(day, date)}"
        aria-label="${longDay(day)}${list.length ? `, ${list.length} ${list.length === 1 ? 'cita' : 'citas'}` : ''}">
        <span>${day.getDate()}</span>
        <i aria-hidden="true">${dots.map((color) => `<b class="${color}"></b>`).join('')}</i>
      </button>`;
  }).join('');

  const today = eventsOn(events, date);
  const from = date > now ? addDays(date, 1) : addDays(now, sameDay(date, now) ? 1 : 0);
  const upcoming = events.filter((event) => event.date >= from && !event.isBlock).slice(0, 5);

  return `
    <div class="cal-strip" data-swipe>${heads}${buttons}</div>
    <div class="cal-phone-day">
      <h2>${longDay(date)}</h2>
      ${today.length
        ? `<ul class="cal-cards">${today.map((event) => eventCard(event)).join('')}</ul>`
        : `<button type="button" class="cal-free" data-new="${isoDate(date)}">Día libre <strong>+ Nueva cita</strong></button>`}
      ${upcoming.length ? `<h3>Próximas citas</h3><ul class="cal-cards">${upcoming.map((event) => eventCard(event, true)).join('')}</ul>` : ''}
    </div>`;
}
