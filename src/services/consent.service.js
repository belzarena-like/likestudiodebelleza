/**
 * Consent Service - Consent form management API calls
 */

import { apiClient } from '../core/api-client.js';

export class ConsentService {
  async searchConsents(filters = {}) {
    return await apiClient.get('/admin/consents', filters);
  }

  async getConsent(consentId) {
    return await apiClient.get(`/admin/consents/${consentId}`);
  }

  async createConsent(consentData) {
    return await apiClient.post('/consents', consentData);
  }

  async updateConsent(consentId, consentData) {
    return await apiClient.put(`/consents/${consentId}`, consentData);
  }

  async uploadSignature(consentId, blob) {
    const formData = new FormData();
    formData.append('file', blob, 'signature.png');
    return await apiClient.putForm(`/consents/${consentId}/signature`, formData);
  }

  async getClientConsents(clientId) {
    return await apiClient.get(`/clients/${clientId}/consents`);
  }
}

export const consentService = new ConsentService();

/** Stored signatures are base64, older ones may already be data URLs. */
export function signatureUrl(consent) {
  const path = consent.signature_image_path;
  if (!path) return null;
  return path.startsWith('data:') ? path : `data:${consent.signature_mime_type || 'image/png'};base64,${path}`;
}
