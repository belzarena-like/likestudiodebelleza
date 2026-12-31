/**
 * Consent Template Service - Editable, versioned consent documents
 */

import { apiClient } from '../core/api-client.js';

const BASE = '/admin/consent-templates';

export class ConsentTemplateService {
  async list({ includeArchived = false } = {}) {
    return await apiClient.get(BASE, { include_archived: includeArchived });
  }

  async get(templateId) {
    return await apiClient.get(`${BASE}/${templateId}`);
  }

  async create(template) {
    return await apiClient.post(BASE, template);
  }

  async update(templateId, template) {
    return await apiClient.put(`${BASE}/${templateId}`, template);
  }

  async setActive(templateId, isActive) {
    return await apiClient.put(`${BASE}/${templateId}/status`, { is_active: isActive });
  }

  async remove(templateId) {
    return await apiClient.delete(`${BASE}/${templateId}`);
  }
}

export const consentTemplateService = new ConsentTemplateService();
