/**
 * Consent form - Read, fill in and sign a consent, or edit a signed one.
 * ?template=<id or slug>  new consent
 * ?consent_id=<id>        edit, always with the text it was signed with
 */

import { consentService, signatureUrl } from '../../src/services/consent.service.js';
import { consentTemplateService } from '../../src/services/consent-template.service.js';
import { serviceService } from '../../src/services/service.service.js';
import { sessionService } from '../../src/services/session.service.js';
import { ConsentDocument } from '../../src/ui/components/consent-document.js';
import { Toast } from '../../src/ui/components/toast.js';
import { toDateValue } from '../../src/core/utils.js';
import { clientPrefill } from '../../src/consents/client-prefill.js';
import {
  buildConsentPayload, fieldMap, isPlaceholderDocument, PROFESSIONALS,
} from '../../src/consents/template-schema.js';

const params = new URLSearchParams(window.location.search);

class ConsentFormController {
  constructor() {
    this.consentId = params.get('consent_id');
    this.dirty = false;
    this.status = document.getElementById('status');
    this.progress = document.getElementById('progress');
    this.nextButton = document.getElementById('next');
    this.saveButton = document.getElementById('save');

    this.nextButton.addEventListener('click', () => this.goToNext());
    this.saveButton.addEventListener('click', () => this.save());
    window.addEventListener('beforeunload', (event) => {
      if (this.dirty) event.preventDefault();
    });
    this.load();
  }

  async load() {
    try {
      const [source, services] = await Promise.all([
        this.consentId ? this.loadConsent() : this.loadTemplate(),
        serviceService.searchServices(null, true).then((data) => data.items).catch(() => []),
      ]);
      this.document = source.document;
      this.consentType = source.consentType;
      this.knownIdNumber = source.knownIdNumber;
      this.savedSessions = source.values.planned_sessions;

      document.title = `${this.document.name} | Like Studio Admin`;
      this.view = new ConsentDocument(document.getElementById('document'), {
        content: this.document.content,
        values: source.values,
        services: services.map((service) => service.name),
        signature: source.signature,
        onChange: () => {
          this.dirty = true;
          this.updateProgress();
        },
      });
      this.total = Math.max(this.view.missing().length, 1);
      this.saveButton.disabled = false;
      this.updateProgress();
    } catch (error) {
      this.status.textContent = 'No se pudo abrir el documento.';
      Toast.error(error.message);
    }
  }

  async loadConsent() {
    document.getElementById('back').href = `consent-view.html?id=${this.consentId}`;
    const consent = await consentService.getConsent(this.consentId);
    return {
      document: consent.document,
      consentType: consent.consent_type,
      values: consent.form_data,
      signature: signatureUrl(consent),
      knownIdNumber: consent.client_id_number,
    };
  }

  async loadTemplate() {
    const wanted = params.get('template');
    const templates = await consentTemplateService.list();
    const summary = templates.find((item) => item.slug === wanted || String(item.id) === wanted);
    if (!summary) throw new Error('Esta plantilla no existe o está archivada.');
    const template = await consentTemplateService.get(summary.id);
    const client = clientPrefill.get() || {};
    const known = fieldMap(template.content);
    const prefill = {
      full_name: client.full_name,
      phone: client.phone,
      email: client.email,
      id_number: isPlaceholderDocument(client.id_number) ? '' : client.id_number,
      treatment: client.service_name,
      therapist_name: PROFESSIONALS.find((name) => name === client.professional_name),
      signed_at: toDateValue(),
    };

    return {
      document: { version_id: template.version_id, name: template.name, content: template.content },
      consentType: template.consent_type,
      knownIdNumber: client.id_number,
      // Only what the client can see in this document is filled in and stored.
      values: Object.fromEntries(Object.entries(prefill).filter(([key]) => known.has(key))),
    };
  }

  updateProgress() {
    const missing = this.view.missing();
    this.total = Math.max(this.total, missing.length);
    this.progress.max = this.total;
    this.progress.value = this.total - missing.length;
    this.nextButton.disabled = !missing.length;
    if (!missing.length) this.status.textContent = 'Todo completo';
    else if (missing.length === 1) this.status.textContent = `Falta: ${missing[0].label}`;
    else this.status.textContent = `Faltan ${missing.length} datos obligatorios`;
  }

  goToNext() {
    const [first] = this.view.missing();
    if (first) this.view.goTo(first);
    return Boolean(first);
  }

  async save() {
    if (this.goToNext()) return;
    this.saveButton.disabled = true;
    this.saveButton.textContent = 'Guardando…';

    try {
      const values = this.view.getValues();
      const payload = buildConsentPayload(this.document, this.consentType, values, this.knownIdNumber);
      const consent = this.consentId
        ? await consentService.updateConsent(this.consentId, payload)
        : await consentService.createConsent(payload);
      // If a later step fails, saving again must update this consent, not add another.
      this.consentId = consent.id;
      this.knownIdNumber = payload.id_number;

      const signature = await this.view.getSignatureBlob();
      if (signature) await consentService.uploadSignature(consent.id, signature);
      await this.planSessions(consent, values);

      this.dirty = false;
      clientPrefill.clear();
      window.location.replace(`consent-view.html?id=${consent.id}&saved=1`);
    } catch (error) {
      Toast.error(`No se pudo guardar: ${error.message}`);
      this.saveButton.disabled = false;
      this.saveButton.textContent = 'Guardar';
    }
  }

  /** The consent is already safe: a failure here is only reported. */
  async planSessions(consent, values) {
    const planned = Number.parseInt(values.planned_sessions, 10);
    if (!planned || planned === Number(this.savedSessions)) return;
    try {
      await sessionService.upsertSession({
        client_id: consent.client_id,
        treatment_name: values.treatment || this.document.name,
        planned_sessions: planned,
        status: 'planned',
        notes: null,
      });
    } catch {
      sessionStorage.setItem('likestudio_consent_warning', 'El consentimiento se guardó, pero no el número de sesiones. Añádelo en Sesiones.');
    }
  }
}

new ConsentFormController();
