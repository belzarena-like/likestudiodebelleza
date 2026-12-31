/**
 * Agenda page: state, requests, clicks and the appointment form.
 * The calendar itself is drawn by agenda-views.js.
 */
import { Toast } from '../../src/ui/components/toast.js';
import { escapeHtml } from '../../src/core/utils.js';
import {
  HOUR_HEIGHT, addDays, addMonths, agendaList, daysBetween, formatDate, isoDate, monthDays,
  monthGrid, monthName, parseIsoDate, phoneCalendar, professionalColor, sameDay, startOfWeek, timeGrid,
  toMinutes, toTime,
} from './agenda-views.js';

const Widgets = window.LikeStudioWidgets;
const BLOCK = '__block__';
const byId = (id) => document.getElementById(id);
const phone = window.matchMedia('(max-width: 760px)');
const container = byId('agenda-container');

const state = {
  view: 'week',
  date: addDays(new Date(), 0),
  monthOpen: false,
  events: [],
  professionals: ['Josemi', 'Liege'],
  hidden: new Set(), // professionals switched off, plus BLOCK
  service: '',
  workingHours: {},
  clients: [],
  services: [],
  editingId: null,
};
let lastRequest = 0;

// ── Requests ───────────────────────────────────────────────────────────

async function api(path, { method = 'GET', body } = {}) {
  const response = await fetch(window.APP_CONFIG.API_BASE_URL + path, {
    method,
    headers: {
      Authorization: `Bearer ${window.likestudioGetAuthToken()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'No se pudo completar la acción.');
  }
  return data;
}

function range() {
  const { date, view } = state;
  if (phone.matches) {
    const days = monthDays(date);
    const today = addDays(new Date(), 0);
    // Upcoming appointments may fall after the month on screen.
    const last = [days[days.length - 1], addDays(date, 30), date < today ? addDays(today, 30) : date]
      .reduce((a, b) => (a > b ? a : b));
    return [days[0], last];
  }
  if (view === 'month') {
    const days = monthDays(date);
    return [days[0], days[days.length - 1]];
  }
  if (view === 'week') return [startOfWeek(date), addDays(startOfWeek(date), 6)];
  if (view === 'list') return [date, addDays(date, 29)];
  return [date, date];
}

function toEvent(item) {
  return {
    id: item.id,
    date: parseIsoDate(item.appointment_date),
    start: String(item.start_time || '').slice(0, 5),
    end: String(item.end_time || '').slice(0, 5),
    service: item.service_name || '',
    client: item.client_name || '',
    notes: item.notes || '',
    professional: item.professional_name || '',
    isBlock: item.appointment_type === 'block',
    raw: item,
  };
}

async function loadEvents() {
  const [first, last] = range();
  const request = ++lastRequest;
  try {
    const data = await api(`/admin/appointments?start_date=${isoDate(first)}&end_date=${isoDate(last)}&limit=1000&offset=0`);
    if (request !== lastRequest) return; // a newer range was asked for
    state.events = data.items.map(toEvent)
      .filter((event) => event.date)
      .sort((a, b) => a.date - b.date || a.start.localeCompare(b.start));
    const names = state.events.map((event) => event.professional).filter(Boolean);
    state.professionals = [...new Set([...state.professionals, ...names])];
    state.events.forEach((event) => { event.color = professionalColor(event.professional, state.professionals); });
    renderFilters();
    render();
  } catch (error) {
    if (request !== lastRequest) return;
    container.innerHTML = `<p class="cal-empty">No se pudo cargar la agenda. <button type="button" class="btn btn-secondary btn-sm" data-retry>Reintentar</button></p>`;
  }
}

// ── Drawing ────────────────────────────────────────────────────────────

function visibleEvents() {
  return state.events.filter((event) => {
    if (event.isBlock) return !state.hidden.has(BLOCK) && !state.hidden.has(event.professional) && !state.service;
    return !state.hidden.has(event.professional) && (!state.service || event.service === state.service);
  });
}

function rangeTitle() {
  const { date, view } = state;
  if (phone.matches || view === 'month') return monthName(date);
  if (view === 'week') {
    const first = startOfWeek(date);
    const last = addDays(first, 6);
    const short = { day: 'numeric', month: 'short' };
    return `${first.toLocaleDateString('es-ES', first.getMonth() === last.getMonth() ? { day: 'numeric' } : short)} – ${last.toLocaleDateString('es-ES', { ...short, year: 'numeric' })}`;
  }
  if (view === 'list') return `Desde el ${date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`;
  return formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
}

function render() {
  const now = new Date();
  const { date, view, workingHours, monthOpen } = state;
  const events = visibleEvents();

  byId('range-text').textContent = rangeTitle();
  byId('calendar-picker').value = isoDate(date);
  byId('today-btn').classList.toggle('is-current', sameDay(date, now));
  byId('range-label').setAttribute('aria-expanded', String(monthOpen));
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });

  if (phone.matches) {
    container.innerHTML = phoneCalendar({ date, events, now, monthOpen });
    return;
  }
  const scroll = container.querySelector('.cal-time')?.scrollTop;
  if (view === 'month') container.innerHTML = monthGrid({ date, events, now });
  else if (view === 'list') container.innerHTML = agendaList({ days: daysBetween(...range()), events });
  else {
    const days = view === 'week' ? daysBetween(...range()) : [date];
    container.innerHTML = timeGrid({ days, events, workingHours, now });
    if (scroll !== undefined) container.querySelector('.cal-time').scrollTop = scroll;
  }
}

function renderFilters() {
  const chips = [
    ...state.professionals.map((name) => ({ key: name, label: name, color: `is-${professionalColor(name, state.professionals)}` })),
    { key: BLOCK, label: 'Bloqueos', color: 'is-block' },
  ];
  byId('filter-chips').innerHTML = chips.map((chip) => `
    <button type="button" class="cal-filter ${chip.color}" data-filter="${escapeHtml(chip.key)}" aria-pressed="${!state.hidden.has(chip.key)}">
      <i aria-hidden="true"></i>${escapeHtml(chip.label)}
    </button>`).join('');
  byId('filters-toggle').classList.toggle('has-active', state.hidden.size > 0 || Boolean(state.service));
}

function goTo(date, view = state.view) {
  state.date = date;
  state.view = view;
  render();
  loadEvents();
}

function step(direction) {
  const { date, view, monthOpen } = state;
  const byMonth = phone.matches ? monthOpen : view === 'month';
  if (byMonth) goTo(addMonths(date, direction));
  else if (phone.matches || view === 'week') goTo(addDays(date, 7 * direction));
  else goTo(addDays(date, (view === 'list' ? 30 : 1) * direction));
}

// ── Appointment form ───────────────────────────────────────────────────

const form = {
  element: byId('booking-form'),
  search: byId('booking-client-search'),
  client: byId('booking-client'),
  phone: byId('booking-phone'),
  service: byId('booking-service'),
  professional: byId('booking-professional'),
  date: byId('booking-date'),
  start: byId('booking-start'),
  end: byId('booking-end'),
  type: byId('booking-type'),
  notes: byId('booking-notes'),
  message: byId('booking-message'),
  submit: byId('booking-submit'),
};

function openModal(id) {
  byId(id).classList.add('is-open');
  byId(id).setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
}

function closeModal(id) {
  byId(id).classList.remove('is-open');
  byId(id).setAttribute('aria-hidden', 'true');
  if (!document.querySelector('.modal-overlay.is-open')) document.body.classList.remove('modal-open');
}

/** Selects a value, adding it first when it is no longer in the list. */
function choose(select, value, label = value) {
  if (value && ![...select.options].some((option) => option.value === String(value))) {
    select.add(new Option(label, value));
  }
  select.value = value || '';
}

function renderClients(query = '') {
  const selected = form.client.value;
  const list = Widgets.filterClients(state.clients, query);
  form.client.innerHTML = Widgets.buildClientOptions(list, { includeNew: true });
  form.client.value = list.some((client) => String(client.id) === selected) ? selected : '';
}

function showPhoneNumber() {
  const client = state.clients.find((item) => String(item.id) === form.client.value);
  form.phone.value = client?.phone || '';
}

function applyType() {
  const isBlock = form.type.value === 'block';
  document.querySelectorAll('[data-only-appointment]').forEach((field) => { field.hidden = isBlock; });
}

function syncEnd() {
  const service = state.services.find((item) => item.name === form.service.value);
  const start = toMinutes(form.start.value);
  if (form.type.value !== 'block' && service?.duration_minutes && start !== null) {
    form.end.value = toTime(start + service.duration_minutes);
  }
}

function openForm({ item = null, copy = false, date = state.date, start = 11 * 60 } = {}) {
  state.editingId = item && !copy ? item.id : null;
  form.element.reset();
  form.message.textContent = '';
  renderClients();

  if (item) {
    form.type.value = item.appointment_type === 'block' ? 'block' : 'appointment';
    choose(form.client, item.client_id, item.client_name || `Cliente #${item.client_id}`);
    form.phone.value = item.client_phone || '';
    choose(form.service, item.appointment_type === 'block' ? '' : item.service_name);
    choose(form.professional, item.professional_name);
    form.date.value = String(item.appointment_date).slice(0, 10);
    form.start.value = String(item.start_time).slice(0, 5);
    form.end.value = String(item.end_time).slice(0, 5);
    form.notes.value = item.notes || '';
  } else {
    form.date.value = isoDate(date);
    form.start.value = toTime(start);
    form.end.value = toTime(start + 60);
  }

  byId('booking-modal-title').textContent = state.editingId ? 'Editar cita' : copy ? 'Duplicar cita' : 'Nueva cita';
  form.submit.textContent = state.editingId ? 'Guardar cambios' : 'Guardar cita';
  byId('booking-delete').hidden = !state.editingId;
  byId('booking-duplicate').hidden = !state.editingId;
  applyType();
  openModal('booking-modal');
}

function readForm() {
  const isBlock = form.type.value === 'block';
  const service = state.services.find((item) => item.name === form.service.value);
  const value = {
    client_id: isBlock ? null : Number(form.client.value) || null,
    service_id: isBlock ? null : service?.id ?? null,
    service_name: isBlock ? 'Bloqueo' : form.service.value,
    professional_name: form.professional.value,
    appointment_date: form.date.value,
    start_time: form.start.value,
    end_time: form.end.value,
    appointment_type: form.type.value,
    notes: form.notes.value.trim(),
  };
  if (!isBlock && !value.client_id) throw new Error('Selecciona un cliente.');
  if (!isBlock && !value.service_name) throw new Error('Selecciona un tratamiento.');
  if (!value.professional_name) throw new Error('Selecciona un profesional.');
  if (!value.appointment_date || !value.start_time || !value.end_time) throw new Error('Completa la fecha y las horas.');
  if (value.end_time <= value.start_time) throw new Error('La hora de fin debe ser posterior a la de inicio.');
  return value;
}

form.element.addEventListener('submit', async (event) => {
  event.preventDefault();
  form.message.textContent = '';
  form.submit.disabled = true;
  try {
    const value = readForm();
    if (state.editingId) {
      await api(`/admin/appointments/${state.editingId}`, { method: 'PUT', body: value });
    } else {
      await api('/admin/appointments', { method: 'POST', body: { ...value, notes: value.notes || null, status: 'scheduled' } });
    }
    Toast.success(state.editingId ? 'Cita actualizada' : 'Cita creada');
    closeModal('booking-modal');
    loadEvents();
  } catch (error) {
    form.message.textContent = error.message;
  } finally {
    form.submit.disabled = false;
  }
});

byId('booking-delete').addEventListener('click', async () => {
  if (!confirm('¿Eliminar esta cita?')) return;
  try {
    await api(`/appointments/${state.editingId}`, { method: 'DELETE' });
    Toast.success('Cita eliminada');
    closeModal('booking-modal');
    loadEvents();
  } catch (error) {
    form.message.textContent = error.message;
  }
});

byId('booking-duplicate').addEventListener('click', () => {
  const event = state.events.find((item) => item.id === state.editingId);
  if (event) openForm({ item: event.raw, copy: true });
});

form.type.addEventListener('change', applyType);
form.service.addEventListener('change', syncEnd);
form.start.addEventListener('change', syncEnd);
form.search.addEventListener('input', () => { renderClients(form.search.value); showPhoneNumber(); });
form.client.addEventListener('change', () => {
  if (form.client.value !== '__new__') {
    showPhoneNumber();
    return;
  }
  form.client.value = '';
  byId('new-client-form').reset();
  byId('new-client-message').textContent = '';
  openModal('client-modal');
});

byId('new-client-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = byId('new-client-message');
  message.textContent = '';
  try {
    const client = await api('/clients', {
      method: 'POST',
      body: {
        full_name: byId('new-client-name').value.trim(),
        id_number: byId('new-client-id-number').value.trim() || `NEW-${Date.now()}`,
        phone: byId('new-client-phone').value.trim(),
        email: byId('new-client-email').value.trim() || null,
      },
    });
    state.clients = [...state.clients.filter((item) => item.id !== client.id), client];
    form.search.value = '';
    renderClients();
    form.client.value = String(client.id);
    showPhoneNumber();
    closeModal('client-modal');
  } catch (error) {
    message.textContent = error.message;
  }
});

document.querySelectorAll('.modal-overlay').forEach((overlay) => {
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay || event.target.closest('[data-close]')) closeModal(overlay.id);
  });
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const open = [...document.querySelectorAll('.modal-overlay.is-open')].pop();
  if (open) closeModal(open.id);
});

// ── Calendar controls ──────────────────────────────────────────────────

container.addEventListener('click', (event) => {
  const target = event.target.closest('[data-event], [data-go-day], [data-new], [data-slots], [data-retry]');
  if (!target) return;
  const { event: id, goDay, new: newDay, slots, fromHour } = target.dataset;
  if (id) {
    openForm({ item: state.events.find((item) => String(item.id) === id).raw });
  } else if (goDay) {
    goTo(parseIsoDate(goDay), 'day');
  } else if (newDay) {
    openForm({ date: parseIsoDate(newDay) });
  } else if (slots) {
    const minutes = ((event.clientY - target.getBoundingClientRect().top) / HOUR_HEIGHT) * 60;
    openForm({ date: parseIsoDate(slots), start: Number(fromHour) * 60 + Math.floor(minutes / 30) * 30 });
  } else {
    loadEvents();
  }
});

let touch = null;
container.addEventListener('touchstart', (event) => {
  touch = event.target.closest('[data-swipe]') ? event.touches[0] : null;
}, { passive: true });
container.addEventListener('touchend', (event) => {
  if (!touch) return;
  const x = event.changedTouches[0].clientX - touch.clientX;
  const y = event.changedTouches[0].clientY - touch.clientY;
  touch = null;
  if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1);
});

document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => goTo(state.date, button.dataset.view));
});
document.querySelectorAll('[data-new-booking]').forEach((button) => {
  button.addEventListener('click', () => openForm());
});
byId('today-btn').addEventListener('click', () => goTo(addDays(new Date(), 0)));
byId('prev-btn').addEventListener('click', () => step(-1));
byId('next-btn').addEventListener('click', () => step(1));

const picker = byId('calendar-picker');
byId('range-label').addEventListener('click', () => {
  if (phone.matches) {
    state.monthOpen = !state.monthOpen;
    render();
  } else if (picker.showPicker) {
    picker.showPicker();
  }
});
picker.addEventListener('change', () => {
  const date = parseIsoDate(picker.value);
  if (date) goTo(date);
});

byId('filters-toggle').addEventListener('click', () => {
  const open = byId('agenda-filters').classList.toggle('is-open');
  byId('filters-toggle').setAttribute('aria-expanded', String(open));
});
byId('filter-chips').addEventListener('click', (event) => {
  const chip = event.target.closest('[data-filter]');
  if (!chip) return;
  const key = chip.dataset.filter;
  if (!state.hidden.delete(key)) state.hidden.add(key);
  renderFilters();
  render();
});
byId('service-filter').addEventListener('change', (event) => {
  state.service = event.target.value;
  renderFilters();
  render();
});
phone.addEventListener('change', () => { render(); loadEvents(); });

// ── Start ──────────────────────────────────────────────────────────────

async function start() {
  renderFilters();
  render();
  loadEvents().then(() => {
    const grid = container.querySelector('.cal-time');
    if (grid) grid.scrollTop = Math.max(0, (grid.querySelector('.cal-now')?.offsetTop || 0) - 180);
  });

  const [clients, services, hours] = await Promise.allSettled([
    api('/admin/clients?limit=1000&offset=0'),
    api('/admin/services?active_only=true&limit=1000&offset=0'),
    api('/admin/working-hours'),
  ]);
  state.clients = clients.value?.items || [];
  state.services = services.value?.items || [];
  (hours.value?.items || []).forEach((item) => { state.workingHours[item.weekday] = item; });

  renderClients();
  form.service.innerHTML = Widgets.buildServiceOptions(state.services);
  byId('service-filter').insertAdjacentHTML('beforeend', state.services
    .map((service) => `<option>${escapeHtml(service.name)}</option>`).join(''));
  render();
}

start();
