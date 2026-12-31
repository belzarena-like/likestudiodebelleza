/**
 * Client prefill - The client chosen before opening a consent.
 * Kept only for this tab, so the next client never sees it.
 */

import { Storage } from '../core/storage.js';

const KEY = 'likestudio_client_prefill_v1';
const storage = new Storage('session');

export const clientPrefill = {
  get: () => storage.get(KEY, null),
  set: (client) => storage.set(KEY, client),
  clear: () => storage.remove(KEY),
};
