/**
 * Consent template editor
 * (no params)  new template
 * ?id=<id>     edit; a changed text is saved as a new version
 * ?copy=<id>   new template starting from another one
 */

import { consentTemplateService } from '../../src/services/consent-template.service.js';
import { serviceService } from '../../src/services/service.service.js';
import { ConsentDocument } from '../../src/ui/components/consent-document.js';
import { Toast } from '../../src/ui/components/toast.js';
import { debounce, deepClone, escapeHtml } from '../../src/core/utils.js';
import {
  createKey, emptyTemplate, FIELD_TYPES, keysInBlock, LOCKED_FIELDS, SIGNING_FIELDS,
} from '../../src/consents/template-schema.js';

const BLOCK_NAMES = {
  heading: 'Título',
  paragraph: 'Párrafo',
  list: 'Lista (un punto por línea)',
  check: 'Casilla para aceptar',
  fields: 'Grupo de campos',
};

const byId = (id) => document.getElementById(id);

function iconButton(action, icon, label, disabled = false) {
  return `<button class="btn btn-ghost btn-sm btn-icon" type="button" data-action="${action}" aria-label="${label}" title="${label}"${disabled ? ' disabled' : ''}>
    <svg class="icon" aria-hidden="true"><use href="../assets/icons.svg#${icon}"></use></svg>
  </button>`;
}

class TemplateEditor {
  constructor() {
    const params = new URLSearchParams(window.location.search);
    this.templateId = params.get('id');
    this.copyFrom = params.get('copy');
    this.services = [];
    this.dirty = false;
    this.refreshPreview = debounce(() => this.renderPreview(), 250);
    this.load();
  }

  async load() {
    try {
      const source = this.templateId || this.copyFrom;
      const [template, services] = await Promise.all([
        source ? consentTemplateService.get(source) : null,
        serviceService.searchServices(null, true).then((data) => data.items).catch(() => []),
      ]);
      this.services = services.map((service) => service.name);
      this.content = template ? deepClone(template.content) : emptyTemplate();
      byId('name').value = template ? `${template.name}${this.copyFrom ? ' (copia)' : ''}` : '';
      byId('description').value = template?.description || '';
      byId('title').value = this.content.title;
      byId('intro').value = this.content.intro || '';
      if (this.templateId) this.showVersion(template);
      this.wire();
      this.render();
    } catch (error) {
      byId('version-note').textContent = 'No se pudo cargar la plantilla.';
      byId('save').disabled = true;
      Toast.error(error.message);
    }
  }

  showVersion(template) {
    byId('page-title').textContent = template.name;
    byId('version-note').textContent = template.consent_count
      ? `Versión ${template.version}. Lo ya firmado (${template.consent_count}) conserva el texto que se firmó.`
      : `Versión ${template.version}`;
  }

  // ── Events ───────────────────────────────────────────────────────────────

  wire() {
    byId('editor').addEventListener('submit', (event) => {
      event.preventDefault();
      this.save();
    });
    byId('editor').addEventListener('input', () => this.changed());
    byId('title').addEventListener('input', (event) => { this.content.title = event.target.value; });
    byId('intro').addEventListener('input', (event) => { this.content.intro = event.target.value; });

    byId('add-field').addEventListener('click', () => this.addField());
    byId('fields').addEventListener('input', (event) => this.editField(event.target));
    byId('fields').addEventListener('change', (event) => {
      if (event.target.dataset.prop === 'type') this.renderFields(this.indexOf(event.target));
      if (event.target.dataset.prop === 'label') this.renderBlocks();
    });
    byId('fields').addEventListener('click', (event) => {
      if (event.target.closest('[data-action="remove"]')) this.removeField(this.indexOf(event.target));
    });

    byId('add-block').addEventListener('click', (event) => {
      const { add } = event.target.dataset;
      if (add) this.addBlock(add);
    });
    byId('blocks').addEventListener('input', (event) => this.editBlock(event.target));
    byId('blocks').addEventListener('change', (event) => {
      if (event.target.matches('[data-insert]')) this.insertField(event.target);
    });
    byId('blocks').addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (button) this.moveBlock(this.indexOf(button), button.dataset.action);
    });

    window.addEventListener('beforeunload', (event) => {
      if (this.dirty) event.preventDefault();
    });
  }

  indexOf(element) {
    return Number(element.closest('[data-index]').dataset.index);
  }

  changed() {
    this.dirty = true;
    this.refreshPreview();
  }

  // ── Fields ───────────────────────────────────────────────────────────────

  usedKeys() {
    return [
      ...SIGNING_FIELDS.map((field) => field.key),
      ...this.content.fields.map((field) => field.key),
      ...this.content.blocks.map((block) => block.key).filter(Boolean),
    ];
  }

  addField() {
    this.content.fields.push({ key: '', label: '', type: 'text', required: false });
    const index = this.content.fields.length - 1;
    this.renderFields(index);
    byId('fields').querySelector(`[data-index="${index}"] [data-prop="label"]`).focus();
  }

  editField(input) {
    const field = this.content.fields[this.indexOf(input)];
    const { prop } = input.dataset;
    if (prop === 'required') {
      field.required = input.checked;
    } else if (prop === 'options') {
      // Known options keep their value, so signed answers still match.
      const known = new Map((field.options || []).map((option) => [option.label, option.value]));
      field.options = input.value.split('\n').map((line) => line.trim()).filter(Boolean)
        .map((label) => ({ value: known.get(label) ?? label, label }));
    } else {
      field[prop] = input.value;
      if (prop === 'label') {
        const summary = input.closest('.editor-field').querySelector('summary span');
        summary.textContent = input.value || 'Campo nuevo';
      }
    }
  }

  /** Keys are given once, when the name is known, and never change afterwards. */
  nameNewFields() {
    this.content.fields.filter((field) => !field.key && field.label.trim()).forEach((field) => {
      field.key = createKey(field.label, this.usedKeys());
    });
  }

  removeField(index) {
    const field = this.content.fields[index];
    if (field.key && this.content.blocks.some((block) => keysInBlock(block).includes(field.key))) {
      Toast.warning(`«${field.label}» se usa en el contenido. Quítalo primero del texto.`);
      return;
    }
    this.content.fields.splice(index, 1);
    this.render();
    this.changed();
  }

  // ── Blocks ───────────────────────────────────────────────────────────────

  addBlock(type) {
    const block = { type };
    if (type === 'fields') block.keys = [];
    else if (type === 'list') Object.assign(block, { ordered: false, items: [] });
    else block.text = '';
    if (type === 'check') {
      Object.assign(block, { key: createKey('casilla', this.usedKeys()), required: true });
    }
    this.content.blocks.push(block);
    this.renderBlocks();
    byId('blocks').lastElementChild.querySelector('textarea, input')?.focus();
    this.changed();
  }

  editBlock(input) {
    const block = this.content.blocks[this.indexOf(input)];
    const { prop } = input.dataset;
    if (prop === 'text') block.text = input.value;
    if (prop === 'items') block.items = input.value.split('\n').filter((line) => line.trim());
    if (prop === 'ordered' || prop === 'required') block[prop] = input.checked;
    if (prop === 'key') {
      block.keys = [...input.closest('.check-grid').querySelectorAll('input:checked')].map((box) => box.value);
    }
  }

  moveBlock(index, action) {
    const { blocks } = this.content;
    const [block] = blocks.splice(index, 1);
    if (action === 'up') blocks.splice(index - 1, 0, block);
    if (action === 'down') blocks.splice(index + 1, 0, block);
    this.renderBlocks();
    if (action !== 'remove') {
      const target = index + (action === 'up' ? -1 : 1);
      byId('blocks').querySelector(`[data-index="${target}"] [data-action="${action}"]:enabled`)?.focus();
    }
    this.changed();
  }

  insertField(select) {
    const textarea = select.closest('.editor-item').querySelector('textarea');
    const { selectionStart: start, selectionEnd: end } = textarea;
    textarea.setRangeText(`{{${select.value}}}`, start, end, 'end');
    select.value = '';
    textarea.focus();
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  render() {
    this.renderFields();
    this.renderBlocks();
    this.renderPreview();
  }

  renderFields(open = -1) {
    byId('fields').innerHTML = this.content.fields.map((field, index) => {
      const locked = LOCKED_FIELDS.includes(field.key);
      const type = FIELD_TYPES.find((item) => item.value === field.type);
      const hasOptions = ['select', 'multiselect'].includes(field.type);
      return `
        <details class="editor-item editor-field" data-index="${index}"${index === open ? ' open' : ''}>
          <summary><span>${escapeHtml(field.label || 'Campo nuevo')}</span>
            <small>${type.label}${field.required ? ', obligatorio' : ''}</small></summary>
          <div class="form-grid">
            <div>
              <label for="field-label-${index}">Nombre del dato</label>
              <input id="field-label-${index}" data-prop="label" maxlength="200" value="${escapeHtml(field.label)}" />
            </div>
            <div>
              <label for="field-type-${index}">Tipo</label>
              <select id="field-type-${index}" data-prop="type"${locked ? ' disabled' : ''}>
                ${FIELD_TYPES.map((item) => `<option value="${item.value}"${item.value === field.type ? ' selected' : ''}>${item.label}</option>`).join('')}
              </select>
            </div>
            <div class="form-grid-full">
              <label for="field-placeholder-${index}">Ejemplo o ayuda (opcional)</label>
              <input id="field-placeholder-${index}" data-prop="placeholder" maxlength="200" value="${escapeHtml(field.placeholder)}" />
            </div>
            ${hasOptions ? `<div class="form-grid-full">
              <label for="field-options-${index}">Opciones (una por línea)</label>
              <textarea id="field-options-${index}" data-prop="options">${escapeHtml((field.options || []).map((option) => option.label).join('\n'))}</textarea>
            </div>` : ''}
          </div>
          <div class="editor-item-tools">
            <label class="inline-check"><input type="checkbox" data-prop="required"${field.required ? ' checked' : ''}${locked ? ' disabled' : ''} /> Obligatorio</label>
            ${locked ? '<small class="form-message">Necesario para guardar el cliente.</small>'
              : '<button class="btn btn-danger btn-sm" type="button" data-action="remove">Eliminar campo</button>'}
          </div>
        </details>`;
    }).join('');
  }

  renderBlocks() {
    this.nameNewFields();
    const fields = [...this.content.fields.filter((field) => field.key), ...SIGNING_FIELDS];
    const last = this.content.blocks.length - 1;

    byId('blocks').innerHTML = this.content.blocks.map((block, index) => `
      <div class="editor-item" data-index="${index}">
        <div class="editor-item-head">
          <strong>${BLOCK_NAMES[block.type]}</strong>
          ${iconButton('up', 'up', 'Subir', index === 0)}
          ${iconButton('down', 'down', 'Bajar', index === last)}
          ${iconButton('remove', 'trash', 'Quitar')}
        </div>
        ${this.blockBody(block, fields)}
      </div>`).join('');
  }

  blockBody(block, fields) {
    if (block.type === 'fields') {
      return `<div class="check-grid">${fields.map((field) => `
        <label><input type="checkbox" data-prop="key" value="${field.key}"${block.keys.includes(field.key) ? ' checked' : ''} /> ${escapeHtml(field.label)}</label>`).join('')}
      </div>`;
    }

    const isList = block.type === 'list';
    const text = isList ? (block.items || []).join('\n') : block.text;
    const flag = {
      list: ['ordered', 'Numerada'],
      check: ['required', 'Obligatoria'],
    }[block.type];
    const canInsert = ['paragraph', 'list'].includes(block.type);

    return `
      <textarea data-prop="${isList ? 'items' : 'text'}" aria-label="${BLOCK_NAMES[block.type]}">${escapeHtml(text)}</textarea>
      <div class="editor-item-tools">
        ${canInsert ? `<select data-insert aria-label="Insertar campo">
          <option value="">Insertar campo…</option>
          ${fields.map((field) => `<option value="${field.key}">${escapeHtml(field.label)}</option>`).join('')}
        </select>` : ''}
        ${flag ? `<label class="inline-check"><input type="checkbox" data-prop="${flag[0]}"${block[flag[0]] ? ' checked' : ''} /> ${flag[1]}</label>` : ''}
      </div>`;
  }

  renderPreview() {
    new ConsentDocument(byId('preview'), {
      content: {
        ...this.content,
        title: this.content.title || 'Título del documento',
        fields: this.content.fields.filter((field) => field.key),
      },
      services: this.services,
    });
  }

  // ── Saving ───────────────────────────────────────────────────────────────

  /** First problem found, in words the studio understands. */
  problem() {
    if (byId('name').value.trim().length < 2) return ['Escribe el nombre de la plantilla.', byId('name')];
    if (this.content.title.trim().length < 2) return ['Escribe el título del documento.', byId('title')];

    const field = this.content.fields.findIndex((item) => !item.label.trim());
    if (field >= 0) return ['Hay un campo sin nombre.', byId(`field-label-${field}`)];
    const noOptions = this.content.fields.findIndex((item) => (
      ['select', 'multiselect'].includes(item.type) && !item.options?.length));
    if (noOptions >= 0) return ['Añade las opciones de la lista.', byId(`field-options-${noOptions}`)];

    const known = new Set([...this.content.fields, ...SIGNING_FIELDS].map((item) => item.key));
    const unknown = this.content.blocks.flatMap(keysInBlock).find((key) => !known.has(key));
    if (unknown) return [`El texto usa {{${unknown}}}, que no es un campo de esta plantilla.`];

    const check = this.content.blocks.findIndex((block) => block.type === 'check' && !block.text.trim());
    if (check >= 0) {
      return ['Hay una casilla sin texto.', byId('blocks').querySelector(`[data-index="${check}"] textarea`)];
    }
    if (!this.content.blocks.length) return ['El documento está vacío.'];
    return null;
  }

  async save() {
    this.nameNewFields();
    const problem = this.problem();
    if (problem) {
      const [message, input] = problem;
      Toast.error(message);
      const details = input?.closest('details');
      if (details) details.open = true;
      input?.focus();
      return;
    }

    const button = byId('save');
    button.disabled = true;
    try {
      const body = {
        name: byId('name').value.trim(),
        description: byId('description').value.trim() || null,
        content: {
          ...this.content,
          blocks: this.content.blocks.filter((block) => (
            block.type === 'fields' ? block.keys.length
              : block.type === 'list' ? block.items.length : block.text.trim())),
        },
      };
      const saved = this.templateId
        ? await consentTemplateService.update(this.templateId, body)
        : await consentTemplateService.create(body);
      this.templateId = saved.id;
      this.dirty = false;
      this.content = deepClone(saved.content);
      window.history.replaceState({}, '', `consent-template-editor.html?id=${saved.id}`);
      this.showVersion(saved);
      this.render();
      Toast.success('Plantilla guardada');
    } catch (error) {
      Toast.error(`No se pudo guardar: ${error.message}`);
    } finally {
      button.disabled = false;
    }
  }
}

new TemplateEditor();
