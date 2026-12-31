/**
 * Consents Controller - Refactored to use clean architecture
 */

import { consentService } from '../../src/services/consent.service.js';
import { consentTemplateService } from '../../src/services/consent-template.service.js';
import { escapeHtml, formatDate } from '../../src/core/utils.js';
import { isPlaceholderDocument } from '../../src/consents/template-schema.js';
import { Toast } from '../../src/ui/components/toast.js';

class ConsentsController {
  constructor() {
    this.LIMIT = 20;
    this.offset = 0;
    this.lastTotal = 0;

    // DOM elements
    this.form = document.getElementById('search-form');
    this.summary = document.getElementById('summary');
    this.tbody = document.getElementById('table-body');

    this.initEventListeners();
    this.applyUrlParams();
    this.loadTemplates();
    this.load();
  }

  initEventListeners() {
    // Search form
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.offset = 0;
      this.load();
    });

    // Reset button
    document.getElementById('reset').addEventListener('click', () => {
      this.form.reset();
      this.offset = 0;
      this.load();
    });

    // Pagination
    document.getElementById('prev').addEventListener('click', () => {
      this.offset = Math.max(0, this.offset - this.LIMIT);
      this.load();
    });

    document.getElementById('next').addEventListener('click', () => {
      if (this.offset + this.LIMIT < this.lastTotal) {
        this.offset += this.LIMIT;
        this.load();
      }
    });

    // Autocomplete (if available)
    const nameInput = document.getElementById('full_name');
    if (window.LikeStudioWidgets && nameInput) {
      window.LikeStudioWidgets.attachClientAutocomplete(nameInput, { minChars: 2 });
      nameInput.addEventListener('ls:select', () => {
        this.offset = 0;
        this.load();
      });
    }
  }

  applyUrlParams() {
    const urlParams = new URLSearchParams(window.location.search);
    ['full_name', 'id_number', 'signed_from', 'signed_to'].forEach(key => {
      const value = urlParams.get(key);
      if (value && this.form.elements[key]) {
        this.form.elements[key].value = value;
      }
    });
  }

  async loadTemplates() {
    try {
      const templates = await consentTemplateService.list({ includeArchived: true });
      const select = this.form.elements.template_id;
      select.insertAdjacentHTML('beforeend', templates
        .map(template => `<option value="${template.id}">${escapeHtml(template.name)}</option>`)
        .join(''));
    } catch (error) {
      Toast.error('No se pudieron cargar los tipos de consentimiento');
    }
  }

  async load() {
    try {
      this.summary.textContent = 'Cargando...';
      
      const formData = new FormData(this.form);
      const filters = {
        limit: this.LIMIT,
        offset: this.offset,
      };

      ['full_name', 'id_number', 'therapist_name', 'template_id', 'signed_from', 'signed_to'].forEach(key => {
        const value = formData.get(key);
        if (value) {
          filters[key] = value;
        }
      });

      const data = await consentService.searchConsents(filters);
      
      this.lastTotal = data.total;
      this.renderRows(data.items);
      this.updateSummary(data);
      this.updatePagination(data);
    } catch (error) {
      this.summary.textContent = 'Error al cargar consentimientos';
      this.tbody.innerHTML = '';
      Toast.error('No se pudieron obtener los consentimientos');
    }
  }

  renderRows(items) {
    if (!items.length) {
      this.tbody.innerHTML = `<tr><td class="admin-table-empty" colspan="7">Sin resultados.</td></tr>`;
      return;
    }

    this.tbody.innerHTML = items.map(item => `
      <tr>
        <td data-label="Fecha">${formatDate(`${item.signed_at}T00:00:00`)}</td>
        <td data-label="Cliente">${escapeHtml(item.client_name)}</td>
        <td data-label="DNI/NIE">${isPlaceholderDocument(item.client_id_number) ? '—' : escapeHtml(item.client_id_number)}</td>
        <td data-label="Documento">${escapeHtml(item.template_name)}</td>
        <td data-label="Tratamiento">${escapeHtml(item.treatment_areas)}</td>
        <td data-label="Profesional">${escapeHtml(item.therapist_name)}</td>
        <td data-label="Acciones"><div class="row-actions">
          <a class="btn btn-secondary btn-sm" href="consent-view.html?id=${item.id}">Ver</a>
          <a class="btn btn-ghost btn-sm" href="consent-form.html?consent_id=${item.id}">Editar</a>
        </div></td>
      </tr>`).join('');
  }

  updateSummary(data) {
    const from = data.total === 0 ? 0 : data.offset + 1;
    const to = Math.min(data.offset + data.limit, data.total);
    this.summary.textContent = `Mostrando ${from}–${to} de ${data.total} consentimientos.`;
  }

  updatePagination(data) {
    document.getElementById('prev').disabled = data.offset <= 0;
    document.getElementById('next').disabled = data.offset + data.limit >= data.total;
  }
}

// Initialize controller
new ConsentsController();
