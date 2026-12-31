/**
 * Consent selector - Choose the client and the document to sign
 */

import { appointmentService } from '../../src/services/appointment.service.js';
import { consentTemplateService } from '../../src/services/consent-template.service.js';
import { clientPrefill } from '../../src/consents/client-prefill.js';
import { isPlaceholderDocument } from '../../src/consents/template-schema.js';
import { escapeHtml, toDateValue } from '../../src/core/utils.js';

/** Which of the original documents fits a service name. */
function suggestedSlug(serviceName) {
  const name = String(serviceName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (!name) return null;
  if (name.includes('capilar')) return 'capilar-condiciones';
  if (name.includes('eliminacion') || name.includes('tatuaje')) return 'laser-eliminacion';
  if (name.includes('laser') || name.includes('depil')) return 'laser-depilacion';
  if (name.includes('micro') || name.includes('ceja') || name.includes('labio')) return 'micropigmentacion';
  return 'estetico';
}

class ConsentSelectorController {
  constructor() {
    this.day = document.getElementById('day');
    this.professional = document.getElementById('professional');
    this.appointmentList = document.getElementById('appointments');
    this.templateList = document.getElementById('templates');
    this.templates = [];
    this.appointments = [];

    this.day.value = toDateValue();
    this.day.addEventListener('change', () => this.loadAppointments());
    this.professional.addEventListener('change', () => this.renderAppointments());
    this.appointmentList.addEventListener('click', (event) => {
      const item = event.target.closest('[data-index]');
      if (item) this.selectAppointment(this.visibleAppointments()[item.dataset.index]);
    });
    document.getElementById('clear-client').addEventListener('click', () => this.select(null));

    const search = document.getElementById('client-search');
    window.LikeStudioWidgets.attachClientAutocomplete(search, { minChars: 2 });
    search.addEventListener('ls:select', ({ detail }) => {
      this.select({
        full_name: detail.full_name,
        id_number: detail.id_number,
        phone: detail.phone,
        email: detail.email,
      });
      search.value = '';
    });

    this.select(this.clientFromUrl() || clientPrefill.get());
    this.loadTemplates();
    this.loadAppointments();
  }

  /** The sessions page opens this one with the client in the address. */
  clientFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (!params.get('client_name')) return null;
    window.history.replaceState({}, '', window.location.pathname);
    return {
      full_name: params.get('client_name'),
      id_number: params.get('client_id_number') || '',
      phone: params.get('client_phone') || '',
      service_name: params.get('service_name') || '',
      professional_name: params.get('professional_name') || '',
    };
  }

  select(client) {
    this.client = client;
    if (client) clientPrefill.set(client);
    else clientPrefill.clear();

    document.getElementById('selected-client').hidden = !client;
    if (client) {
      const details = [
        client.phone,
        isPlaceholderDocument(client.id_number) ? '' : client.id_number,
        client.service_name,
      ].filter(Boolean).join(', ');
      document.getElementById('selected-client-name').innerHTML =
        `<strong>${escapeHtml(client.full_name)}</strong><br />${escapeHtml(details)}`;
    }
    this.renderTemplates();
  }

  selectAppointment(item) {
    this.select({
      full_name: item.client_name,
      phone: item.client_phone || '',
      service_name: item.service_name || '',
      professional_name: item.professional_name || '',
    });
  }

  async loadTemplates() {
    try {
      this.templates = await consentTemplateService.list();
      this.renderTemplates();
    } catch {
      this.templateList.innerHTML = '<p class="form-note">No se pudieron cargar los documentos.</p>';
    }
  }

  renderTemplates() {
    if (!this.templates.length) return;
    const suggested = suggestedSlug(this.client?.service_name);
    const ordered = [...this.templates]
      .sort((a, b) => (b.slug === suggested) - (a.slug === suggested));
    this.templateList.innerHTML = ordered.map((template) => `
      <a class="pick-item" href="consent-form.html?template=${encodeURIComponent(template.slug)}">
        <strong>${escapeHtml(template.name)}${template.slug === suggested ? ' <span class="badge badge-purple">Sugerido</span>' : ''}</strong>
        <small>${escapeHtml(template.description)}</small>
      </a>`).join('');
  }

  async loadAppointments() {
    this.appointmentList.innerHTML = '<p class="form-note">Cargando citas…</p>';
    try {
      const data = await appointmentService.searchAppointments({
        start_date: this.day.value,
        end_date: this.day.value,
        appointment_type: 'appointment',
        limit: 200,
        offset: 0,
      });
      this.appointments = data.items;
      this.renderAppointments();
    } catch {
      this.appointmentList.innerHTML = '<p class="form-note">No se pudieron cargar las citas.</p>';
    }
  }

  visibleAppointments() {
    const wanted = this.professional.value;
    return this.appointments.filter((item) => !wanted || item.professional_name === wanted);
  }

  renderAppointments() {
    const items = this.visibleAppointments();
    this.appointmentList.innerHTML = items.length
      ? items.map((item, index) => `
        <button class="pick-item" type="button" data-index="${index}">
          <strong>${escapeHtml(item.client_name || 'Cliente')}</strong>
          <small>${escapeHtml([String(item.start_time || '').slice(0, 5), item.service_name].filter(Boolean).join(', '))}</small>
        </button>`).join('')
      : '<p class="form-note">No hay citas este día.</p>';
  }
}

new ConsentSelectorController();
