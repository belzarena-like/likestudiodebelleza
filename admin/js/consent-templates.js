/**
 * Consent templates - List and manage the documents clients sign
 */

import { consentTemplateService } from '../../src/services/consent-template.service.js';
import { Toast } from '../../src/ui/components/toast.js';
import { escapeHtml } from '../../src/core/utils.js';

const list = document.getElementById('templates');
const showArchived = document.getElementById('show-archived');

function row(template) {
  const count = template.consent_count;
  const usage = count === 0 ? 'Sin firmas todavía' : `${count} ${count === 1 ? 'firmado' : 'firmados'}`;
  const canDelete = !template.is_builtin && count === 0;
  const actions = template.is_active
    ? `<a class="btn btn-sm" href="consent-form.html?template=${encodeURIComponent(template.slug)}">Usar</a>
       <a class="btn btn-secondary btn-sm" href="consent-template-editor.html?id=${template.id}">Editar</a>
       <a class="btn btn-secondary btn-sm" href="consent-template-editor.html?copy=${template.id}">Duplicar</a>
       <button class="btn btn-ghost btn-sm" type="button" data-action="archive">Archivar</button>`
    : '<button class="btn btn-secondary btn-sm" type="button" data-action="restore">Recuperar</button>';

  return `
    <article class="panel template-row${template.is_active ? '' : ' is-archived'}" data-id="${template.id}" data-name="${escapeHtml(template.name)}">
      <div>
        <h2>${escapeHtml(template.name)}${template.is_active ? '' : ' <span class="badge">Archivada</span>'}</h2>
        <p>${escapeHtml(template.description)}</p>
        <p>${usage}, versión ${template.version}</p>
      </div>
      <div class="form-actions">
        ${actions}
        ${canDelete ? '<button class="btn btn-danger btn-sm" type="button" data-action="delete">Eliminar</button>' : ''}
      </div>
    </article>`;
}

async function load() {
  try {
    const templates = await consentTemplateService.list({ includeArchived: showArchived.checked });
    list.innerHTML = templates.length
      ? templates.map(row).join('')
      : '<p class="empty-state">No hay plantillas activas. Crea una nueva o recupera una archivada.</p>';
  } catch (error) {
    list.innerHTML = '<p class="form-note">No se pudieron cargar las plantillas.</p>';
    Toast.error(error.message);
  }
}

const ACTIONS = {
  async archive(id, name) {
    await consentTemplateService.setActive(id, false);
    Toast.success(`«${name}» archivada. Los consentimientos firmados se conservan.`);
  },
  async restore(id, name) {
    await consentTemplateService.setActive(id, true);
    Toast.success(`«${name}» vuelve a estar disponible.`);
  },
  async delete(id, name) {
    if (!window.confirm(`¿Eliminar la plantilla «${name}»? No se puede deshacer.`)) return;
    await consentTemplateService.remove(id);
    Toast.success(`«${name}» eliminada.`);
  },
};

list.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { id, name } = button.closest('[data-id]').dataset;
  button.disabled = true;
  try {
    await ACTIONS[button.dataset.action](id, name);
  } catch (error) {
    Toast.error(error.message);
  }
  load();
});

showArchived.addEventListener('change', load);
load();
