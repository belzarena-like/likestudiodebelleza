/**
 * Consent template schema - Rules shared by the form, the viewer and the editor.
 * Pure functions, no DOM.
 *
 * content = { title, intro, fields: [...], blocks: [...] }
 * Texts may contain {{key}}: the place where that field is filled in.
 */

export const FIELD_TYPES = [
  { value: 'text', label: 'Texto corto' },
  { value: 'textarea', label: 'Texto largo' },
  { value: 'number', label: 'Número' },
  { value: 'date', label: 'Fecha' },
  { value: 'tel', label: 'Teléfono' },
  { value: 'email', label: 'Email' },
  { value: 'select', label: 'Lista (una opción)' },
  { value: 'multiselect', label: 'Lista (varias opciones)' },
  { value: 'service', label: 'Servicio del estudio' },
];

export const PROFESSIONALS = ['Josemi', 'Liege'];

/** Present in every document, next to the signature unless the text places them. */
export const SIGNING_FIELDS = [
  { key: 'signed_at', label: 'Fecha de firma', type: 'date', required: true },
  {
    key: 'therapist_name',
    label: 'Profesional',
    type: 'select',
    required: true,
    options: PROFESSIONALS.map((name) => ({ value: name, label: name })),
  },
];

/** Every document needs these to be linked to a client. */
export const LOCKED_FIELDS = ['full_name', 'phone'];

const PLACEHOLDER = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/;
const NO_DOCUMENT = 'NO-DOC-';

/** "Yo, {{full_name}}" → [{ text: 'Yo, ' }, { key: 'full_name' }] */
export function tokenize(text) {
  return String(text || '')
    .split(new RegExp(PLACEHOLDER.source, 'g'))
    .map((part, index) => (index % 2 ? { key: part } : { text: part }))
    .filter((token) => token.key || token.text);
}

export function keysInBlock(block) {
  if (block.type === 'fields') return block.keys || [];
  return [block.text, ...(block.items || [])]
    .flatMap(tokenize)
    .filter((token) => token.key)
    .map((token) => token.key);
}

export function fieldMap(content) {
  return new Map([...SIGNING_FIELDS, ...content.fields].map((field) => [field.key, field]));
}

/** Fields without a place to fill them in. A checkbox text can only repeat an answer. */
export function unplacedFields(content) {
  const placed = new Set(content.blocks.filter((block) => block.type !== 'check').flatMap(keysInBlock));
  return {
    fields: content.fields.filter((field) => !placed.has(field.key)),
    signing: SIGNING_FIELDS.filter((field) => !placed.has(field.key)),
  };
}

export function isEmptyValue(value) {
  return value === undefined || value === null || value === '' || value === false
    || (Array.isArray(value) && !value.length);
}

/** Mandatory fields and checkboxes still to complete: [{ key, label }] */
export function missingAnswers(content, values) {
  const fields = [...content.fields, ...SIGNING_FIELDS].filter((field) => field.required);
  const checks = content.blocks
    .filter((block) => block.type === 'check' && block.required)
    .map((block) => ({ key: block.key, label: block.text }));
  return [...fields, ...checks]
    .filter((item) => isEmptyValue(values[item.key]))
    .map(({ key, label }) => ({ key, label }));
}

export function isPlaceholderDocument(idNumber) {
  return String(idNumber || '').startsWith(NO_DOCUMENT);
}

/**
 * Body for POST/PUT /consents.
 * @param {Object} document - { version_id, name, content }
 * @param {string} consentType
 * @param {Object} values - Answers by key
 * @param {string} [knownIdNumber] - Identifier the client already has in the CRM
 */
export function buildConsentPayload(document, consentType, values, knownIdNumber) {
  const answers = Object.fromEntries(
    Object.entries(values).filter(([, value]) => !isEmptyValue(value)),
  );
  const treatment = [answers.treatment, answers.treatment_area].filter(Boolean).join(' - ');
  const checks = document.content.blocks.filter((block) => block.type === 'check');

  return {
    consent_type: consentType,
    template_version_id: document.version_id,
    form_data: answers,
    full_name: answers.full_name,
    signature_text: answers.full_name,
    id_number: answers.id_number
      || (isPlaceholderDocument(knownIdNumber) ? knownIdNumber : `${NO_DOCUMENT}${Date.now()}`),
    phone: answers.phone || null,
    email: answers.email || null,
    treatment_areas: (treatment || document.name).slice(0, 220),
    medical_conditions: answers.medical_conditions || null,
    personalized_risks: answers.personalized_risks || null,
    case_particularities: answers.case_particularities || null,
    acceptance_points: checks.filter((block) => answers[block.key]).map((block) => block.key),
    photos_allowed: Boolean(answers.photos_allowed),
    therapist_name: answers.therapist_name,
    signed_at: answers.signed_at,
  };
}

/** "Zona a tratar" → "zona_a_tratar", unique among the used keys. */
export function createKey(label, usedKeys) {
  const base = String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 50) || 'campo';
  const used = new Set(usedKeys);
  let key = base;
  for (let suffix = 2; used.has(key); suffix += 1) key = `${base}_${suffix}`;
  return key;
}

/** Starting point for a brand new template. */
export function emptyTemplate() {
  return {
    title: '',
    intro: '',
    fields: [
      { key: 'full_name', label: 'Nombre completo', type: 'text', required: true },
      { key: 'id_number', label: 'DNI / NIE', type: 'text', required: false },
      { key: 'phone', label: 'Teléfono', type: 'tel', required: true },
      { key: 'email', label: 'Email', type: 'email', required: false },
      { key: 'treatment', label: 'Tratamiento', type: 'service', required: true },
    ],
    blocks: [
      {
        type: 'paragraph',
        text: 'Yo, {{full_name}}, con DNI / NIE {{id_number}}, teléfono {{phone}} y email {{email}}, '
          + 'solicito el tratamiento {{treatment}}.',
      },
      { type: 'heading', text: 'Información del tratamiento' },
      { type: 'paragraph', text: '' },
      {
        type: 'check',
        key: 'comprension',
        text: 'He leído y comprendido este documento.',
        required: true,
      },
    ],
  };
}
