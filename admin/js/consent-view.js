/**
 * Consent view - A signed consent exactly as it was read, to check, print or download
 */

import { consentService, signatureUrl } from '../../src/services/consent.service.js';
import { ConsentDocument } from '../../src/ui/components/consent-document.js';
import { Toast } from '../../src/ui/components/toast.js';
import { formatDate } from '../../src/core/utils.js';

const params = new URLSearchParams(window.location.search);
const consentId = params.get('id');
const container = document.getElementById('document');
const subtitle = document.getElementById('subtitle');

function fileName(consent) {
  const name = `${consent.document.name} ${consent.client_name}`;
  return `${name.normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-')}-${consent.signed_at}.pdf`;
}

async function downloadPdf(consent, button) {
  button.disabled = true;
  try {
    await window.html2pdf()
      .set({
        filename: fileName(consent),
        margin: [10, 6],
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4' },
        pagebreak: { mode: ['css', 'legacy'], avoid: '.doc-check, .doc-field, .doc-signature, .doc-text, li, h2' },
      })
      .from(container.querySelector('.doc-sheet'))
      .save();
  } catch {
    Toast.error('No se pudo crear el PDF. Prueba con Imprimir.');
  } finally {
    button.disabled = false;
  }
}

async function load() {
  try {
    const consent = await consentService.getConsent(consentId);
    document.title = `${consent.client_name} | Like Studio Admin`;
    document.getElementById('title').textContent = consent.client_name;
    subtitle.textContent = `${consent.document.name}, firmado el ${formatDate(`${consent.signed_at}T00:00:00`)}`;

    new ConsentDocument(container, {
      content: consent.document.content,
      values: consent.form_data,
      mode: 'view',
      signature: signatureUrl(consent),
    });

    document.getElementById('edit').href = `consent-form.html?consent_id=${consent.id}`;
    document.getElementById('print').addEventListener('click', () => window.print());
    const pdfButton = document.getElementById('pdf');
    pdfButton.addEventListener('click', () => downloadPdf(consent, pdfButton));
    document.getElementById('actions').hidden = false;
  } catch (error) {
    subtitle.textContent = 'No se pudo cargar el consentimiento.';
    Toast.error(error.message);
  }
}

if (params.has('saved')) {
  const warning = sessionStorage.getItem('likestudio_consent_warning');
  sessionStorage.removeItem('likestudio_consent_warning');
  if (warning) Toast.warning(warning);
  else Toast.success('Consentimiento guardado');
  window.history.replaceState({}, '', `consent-view.html?id=${consentId}`);
}
load();
