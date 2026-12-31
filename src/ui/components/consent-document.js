/**
 * Consent document - Draws a consent as a sheet of paper.
 * mode 'fill': fields are completed inside the text while reading.
 * mode 'view': same document, read-only, with the answers and signature.
 * Styles live in css/consent.css
 */

import { escapeHtml, formatDate } from '../../core/utils.js';
import {
  fieldMap, isEmptyValue, missingAnswers, tokenize, unplacedFields,
} from '../../consents/template-schema.js';
import { SignaturePad } from './signature-pad.js';

export class ConsentDocument {
  /**
   * @param {HTMLElement} container
   * @param {Object} options
   * @param {Object} options.content - Template content
   * @param {Object} [options.values] - Answers by key
   * @param {'fill'|'view'} [options.mode]
   * @param {string[]} [options.services] - Names offered by "service" fields
   * @param {string|null} [options.signature] - Image URL of a stored signature
   * @param {() => void} [options.onChange]
   */
  constructor(container, {
    content, values = {}, mode = 'fill', services = [], signature = null, onChange = () => {},
  }) {
    this.container = container;
    this.content = content;
    this.values = { ...values };
    this.mode = mode;
    this.services = services;
    this.signature = signature;
    this.onChange = onChange;
    this.fields = fieldMap(content);
    this.pad = null;
    this.render();
  }

  // ── Public ───────────────────────────────────────────────────────────────

  getValues() {
    return { ...this.values };
  }

  /** Mandatory items left, in reading order: [{ key, label, element }] */
  missing() {
    const items = missingAnswers(this.content, this.values)
      .map((item) => ({ ...item, element: this.container.querySelector(`[data-key="${item.key}"]`) }));
    if (this.needsSignature()) {
      items.push({
        key: 'signature', label: 'Firma', element: this.container.querySelector('.doc-signature-canvas'),
      });
    }
    return items.sort((a, b) => (
      a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    ));
  }

  /** Scroll to an item, point it out and focus it. */
  goTo(item) {
    const target = item.element.closest('.doc-check, .doc-field, .doc-signature') || item.element;
    this.container.querySelectorAll('.is-missing').forEach((node) => node.classList.remove('is-missing'));
    target.classList.add('is-missing');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    const control = item.element.matches('input, select, textarea, canvas')
      ? item.element
      : item.element.querySelector('input');
    control?.focus({ preventScroll: true });
  }

  /** PNG of a new signature, or null when the stored one is kept. */
  async getSignatureBlob() {
    return this.pad && !this.pad.isEmpty() ? this.pad.toBlob() : null;
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  render() {
    const { title, intro, blocks } = this.content;
    const extra = unplacedFields(this.content);
    this.placed = new Set();

    this.container.innerHTML = `
      <article class="doc-sheet${this.mode === 'view' ? ' is-view' : ''}">
        <header class="doc-header">
          <p class="doc-studio">Like Studio</p>
          <h1>${escapeHtml(title)}</h1>
          ${intro ? `<p class="doc-intro">${escapeHtml(intro)}</p>` : ''}
        </header>
        ${blocks.map((block) => this.block(block)).join('')}
        ${this.fieldGrid(extra.fields)}
        <section class="doc-signature">
          ${this.fieldGrid(extra.signing)}
          <h2>Firma</h2>
          ${this.signatureArea()}
          <p class="doc-signature-name">${this.mirror('full_name')}</p>
        </section>
      </article>`;

    if (this.mode === 'fill') this.wire();
  }

  block(block) {
    switch (block.type) {
      case 'heading':
        return `<h2>${this.text(block.text)}</h2>`;
      case 'paragraph':
        return `<p class="doc-text">${this.text(block.text)}</p>`;
      case 'list': {
        const tag = block.ordered ? 'ol' : 'ul';
        return `<${tag}>${(block.items || []).map((item) => `<li>${this.text(item)}</li>`).join('')}</${tag}>`;
      }
      case 'fields':
        return this.fieldGrid((block.keys || []).map((key) => this.fields.get(key)).filter(Boolean));
      case 'check':
        return this.check(block);
      default:
        return '';
    }
  }

  /** Text with its fields in place. The first mention is filled in, the rest repeat it. */
  text(value, repeatOnly = false) {
    return tokenize(value).map((token) => {
      if (!token.key) return escapeHtml(token.text);
      const field = this.fields.get(token.key);
      if (!field) return '';
      if (this.mode === 'view') return `<span class="doc-answer">${this.answer(field)}</span>`;
      if (repeatOnly || this.placed.has(field.key)) return this.mirror(field.key);
      return this.control(field, true);
    }).join('');
  }

  mirror(key) {
    const field = this.fields.get(key);
    return `<span class="doc-mirror" data-mirror="${key}">${field ? this.answer(field) : ''}</span>`;
  }

  fieldGrid(fields) {
    if (!fields.length) return '';
    return `<div class="doc-fields">${fields.map((field) => {
      const wide = ['textarea', 'multiselect'].includes(field.type) ? ' is-wide' : '';
      if (this.mode === 'view' || this.placed.has(field.key)) {
        return `<div class="doc-field${wide}">
          <span class="doc-label">${escapeHtml(field.label)}</span>
          ${this.mode === 'view' ? `<span class="doc-answer">${this.answer(field)}</span>` : this.mirror(field.key)}
        </div>`;
      }
      const label = `${escapeHtml(field.label)}${field.required ? ' <span class="doc-required">*</span>' : ''}`;
      return `<div class="doc-field${wide}">
        ${field.type === 'multiselect'
          ? `<span class="doc-label">${label}</span>`
          : `<label class="doc-label" for="doc-${field.key}">${label}</label>`}
        ${this.control(field, false)}
      </div>`;
    }).join('')}</div>`;
  }

  options(field) {
    const options = field.type === 'service'
      ? this.services.map((name) => ({ value: name, label: name }))
      : [...(field.options || [])];
    const value = this.values[field.key];
    // An answer that is no longer on the list must survive an edit.
    if (field.type !== 'multiselect' && !isEmptyValue(value)
      && !options.some((option) => option.value === String(value))) {
      options.push({ value: String(value), label: String(value) });
    }
    return options;
  }

  control(field, inline) {
    this.placed.add(field.key);
    const value = this.values[field.key];
    const attributes = [
      `id="doc-${field.key}"`,
      `data-key="${field.key}"`,
      `class="doc-input${inline ? ' is-inline' : ''}"`,
      inline ? `aria-label="${escapeHtml(field.label)}"` : '',
      field.required ? 'aria-required="true"' : '',
    ].join(' ');

    if (field.type === 'multiselect') {
      const chosen = Array.isArray(value) ? value : [];
      return `<span class="doc-options" id="doc-${field.key}" data-key="${field.key}" role="group" aria-label="${escapeHtml(field.label)}">
        ${this.options(field).map((option) => `<label>
          <input type="checkbox" value="${escapeHtml(option.value)}"${chosen.includes(option.value) ? ' checked' : ''} />
          ${escapeHtml(option.label)}
        </label>`).join('')}
      </span>`;
    }

    if (['select', 'service'].includes(field.type)) {
      return `<select ${attributes}>
        <option value="">${escapeHtml(inline ? field.label : 'Seleccionar…')}</option>
        ${this.options(field).map((option) => (
          `<option value="${escapeHtml(option.value)}"${option.value === String(value ?? '') ? ' selected' : ''}>${escapeHtml(option.label)}</option>`
        )).join('')}
      </select>`;
    }

    if (field.type === 'textarea' && !inline) {
      return `<textarea ${attributes} rows="3" placeholder="${escapeHtml(field.placeholder)}">${escapeHtml(value)}</textarea>`;
    }

    const type = field.type === 'textarea' ? 'text' : field.type;
    const placeholder = field.placeholder || (inline ? field.label : '');
    const numeric = type === 'number' ? ' min="0" step="any" inputmode="decimal"' : '';
    return `<input ${attributes} type="${type}"${numeric} value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" />`;
  }

  check(block) {
    const checked = this.values[block.key] === true;
    if (this.mode === 'view') {
      return `<p class="doc-check${checked ? ' is-checked' : ''}">
        <span class="doc-box" role="img" aria-label="${checked ? 'Aceptado' : 'No aceptado'}">${checked ? '✓' : ''}</span>
        <span>${this.text(block.text)}</span>
      </p>`;
    }
    return `<label class="doc-check">
      <input type="checkbox" data-key="${block.key}"${checked ? ' checked' : ''} />
      <span>${this.text(block.text, true)}${block.required
        ? ' <span class="doc-required">*</span>'
        : ' <span class="doc-optional">(opcional)</span>'}</span>
    </label>`;
  }

  /** Readable answer, already escaped. */
  answer(field) {
    const value = this.values[field.key];
    if (isEmptyValue(value)) return this.mode === 'view' ? '—' : '&nbsp;';
    if (field.type === 'date') return escapeHtml(formatDate(`${value}T00:00:00`));
    const label = (item) => (field.options || []).find((option) => option.value === String(item))?.label ?? item;
    return escapeHtml(Array.isArray(value) ? value.map(label).join(', ') : label(value));
  }

  // ── Signature ────────────────────────────────────────────────────────────

  signatureArea() {
    if (this.signature) {
      return `<img class="doc-signature-image" src="${escapeHtml(this.signature)}" alt="Firma" />
        ${this.mode === 'fill' ? '<button type="button" class="btn btn-sm doc-button" data-sign-again>Volver a firmar</button>' : ''}`;
    }
    if (this.mode === 'view') return '<p class="doc-text">Sin firma guardada.</p>';
    return `<p class="doc-hint">Firma dentro del recuadro con el dedo o el ratón.</p>
      <canvas class="doc-signature-canvas" tabindex="0" aria-label="Recuadro para firmar"></canvas>
      <button type="button" class="btn btn-sm doc-button" data-clear-signature>Borrar firma</button>`;
  }

  needsSignature() {
    return this.mode === 'fill' && !this.signature && (!this.pad || this.pad.isEmpty());
  }

  wireSignature() {
    const canvas = this.container.querySelector('.doc-signature-canvas');
    this.pad = canvas ? new SignaturePad(canvas, () => {
      canvas.closest('.doc-signature').classList.remove('is-missing');
      this.onChange();
    }) : null;
  }

  // ── Events ───────────────────────────────────────────────────────────────

  wire() {
    const sheet = this.container.querySelector('.doc-sheet');
    sheet.querySelectorAll('input.is-inline').forEach(fitWidth);
    sheet.addEventListener('input', (event) => this.read(event.target));

    sheet.addEventListener('click', (event) => {
      if (event.target.closest('[data-clear-signature]')) this.pad.clear();
      if (event.target.closest('[data-sign-again]')) {
        this.signature = null;
        this.render();
        this.onChange();
      }
    });
    this.wireSignature();
  }

  read(input) {
    const holder = input.closest('[data-key]');
    if (!holder) return;
    const { key } = holder.dataset;

    if (holder.matches('.doc-options')) {
      this.values[key] = [...holder.querySelectorAll('input:checked')].map((box) => box.value);
    } else {
      this.values[key] = input.type === 'checkbox' ? input.checked : input.value.trim();
    }

    if (input.matches('input.is-inline')) fitWidth(input);
    (input.closest('.doc-check, .doc-field') || input).classList.remove('is-missing');
    const field = this.fields.get(key);
    if (field) {
      this.container.querySelectorAll(`[data-mirror="${key}"]`).forEach((node) => {
        node.innerHTML = this.answer(field);
      });
    }
    this.onChange();
  }
}

/** Inline inputs grow with what is typed, so the sentence keeps reading well. */
function fitWidth(input) {
  if (input.type === 'date') return;
  const length = Math.max(input.value.length, input.placeholder.length, 4);
  input.style.width = `${Math.min(length + 3, 48)}ch`;
}
