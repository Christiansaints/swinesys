import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
import { publishFarmDataUpdate } from '@/lib/farmDataUpdates';
import { canReplayEntry, entryPaths, listOfflineEntries, putOfflineEntry, SYNC_FARM_ENTRIES, syncOfflineEntries } from '@/lib/offlineEntries';

const localApiHost = window.location.hostname === '127.0.0.1' ? '127.0.0.1' : 'localhost';
const API_URL = import.meta.env.VITE_API_URL || `http://${localApiHost}:5000/api`;

const api = axios.create({ baseURL: API_URL });
const authApi = axios.create({ baseURL: API_URL, withCredentials: true });

export type PrivacyNoticeDetails = { controller: string | null; contact: string | null; retention: string | null };

export async function loadPrivacyNotice(signal: AbortSignal) {
  const response = await authApi.get<PrivacyNoticeDetails>('/privacy-notice', { signal, timeout: 5000, withCredentials: false });
  return response.data;
}

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

interface AccessCredentials {
  token: string;
  sessionId: string;
}

interface AuthenticatedRequest extends InternalAxiosRequestConfig {
  authSessionId?: string;
  retried?: boolean;
  offlineWrite?: 'create' | 'replay';
}

let access: AccessCredentials | undefined;
let offlineOwner: string | undefined;
let draining = false;
export const offlineEntriesEvent = 'swinesys-offline-entries-changed';
let authQueue: Promise<unknown> = Promise.resolve();
let pendingRefresh: Promise<boolean> | undefined;
let refreshCooldown: { until: number; error: unknown } | undefined;
const sessionEvents = new EventTarget();

function serializeAuth<T>(operation: () => Promise<T>): Promise<T> {
  // The cookie is shared by tabs. Read it only after the previous auth request completes.
  const result = authQueue.then(() => navigator.locks
    ? navigator.locks.request('swinesys-auth', operation)
    : operation());
  authQueue = result.catch(() => undefined);
  return result;
}

function endSession() {
  if (access && 'serviceWorker' in navigator) {
    navigator.serviceWorker.controller?.postMessage({ type: 'SWINESYS_CLEAR_READS', sessionId: access.sessionId });
  }
  access = undefined;
  offlineOwner = undefined;
  refreshCooldown = undefined;
  sessionEvents.dispatchEvent(new Event('expired'));
}

export function onSessionEnded(listener: () => void) {
  sessionEvents.addEventListener('expired', listener);
  return () => sessionEvents.removeEventListener('expired', listener);
}

export function signIn(username: string, password: string) {
  return serializeAuth(async () => {
    const { data } = await authApi.post<AccessCredentials & { user: AuthUser }>('/auth/login', { username, password });
    access = { token: data.token, sessionId: data.sessionId };
    offlineOwner = data.user.id;
    void replayOfflineEntries();
    refreshCooldown = undefined;
    return data.user;
  });
}

export function signOut() {
  return serializeAuth(async () => {
    await authApi.post('/auth/logout', { sessionId: access?.sessionId });
    endSession();
  });
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const sessionId = access?.sessionId;
  await api.post('/auth/password', { currentPassword, newPassword }, { withCredentials: true });
  if (access?.sessionId === sessionId) endSession();
}

function refreshAccess(expected = access) {
  if (pendingRefresh) return pendingRefresh;

  pendingRefresh = serializeAuth(async () => {
    if (access !== expected) return access?.sessionId === expected?.sessionId && Boolean(access);
    if (refreshCooldown && Date.now() < refreshCooldown.until) throw refreshCooldown.error;
    refreshCooldown = undefined;
    try {
      const { data } = await authApi.post<AccessCredentials>('/auth/refresh');
      if (expected && data.sessionId !== expected.sessionId) {
        endSession();
        return false;
      }
      access = data;
      return true;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        endSession();
        return false;
      }
      const seconds = authRetryAfter(error);
      if (seconds) refreshCooldown = { until: Date.now() + seconds * 1000, error };
      throw error;
    }
  }).finally(() => { pendingRefresh = undefined; });

  return pendingRefresh;
}

export function authRetryAfter(error: unknown) {
  if (!axios.isAxiosError(error) || error.response?.status !== 429) return undefined;
  const seconds = Number(error.response.headers['retry-after'] ?? error.response.data?.retryAfter);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined;
}

export function authErrorMessage(error: unknown, fallback: string) {
  return axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
    ? error.response.data.error
    : fallback;
}

export async function restoreSession() {
  if (!access && !(await refreshAccess())) return null;
  const { data } = await api.get<AuthUser>('/auth/me');
  offlineOwner = data.id;
  void replayOfflineEntries();
  return data;
}

function notifyOfflineEntries() {
  window.dispatchEvent(new Event(offlineEntriesEvent));
}

function registerBackgroundSync() {
  if (API_URL !== '/api' || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready.then(registration =>
    (registration as ServiceWorkerRegistration & { sync?: { register: (name: string) => Promise<void> } })
      .sync?.register(SYNC_FARM_ENTRIES),
  ).catch(() => {});
}

function offlineRequest(id: string, offlineWrite: 'create' | 'replay'): AxiosRequestConfig & { offlineWrite: 'create' | 'replay' } {
  return { headers: { 'Idempotency-Key': id }, offlineWrite };
}

export async function submitFarmEntry<T = unknown>(path: string, data: object, dependsOn?: string) {
  const ownerId = offlineOwner;
  if (!ownerId || !entryPaths.has(path) || !window.isSecureContext || !('indexedDB' in window)) {
    if (dependsOn) throw new Error('Sign in on a browser with offline storage to save this dependent entry.');
    return api.post<T>(path, data);
  }
  const id = crypto.randomUUID();
  if (navigator.onLine && !dependsOn) {
    try {
      return await api.post<T>(path, data, offlineRequest(id, 'create'));
    } catch (error) {
      if (!axios.isAxiosError(error) || axios.isCancel(error) ||
        (error.response && ![502, 503, 504].includes(error.response.status))) throw error;
    }
  }
  const entries = await listOfflineEntries(ownerId);
  if (entries.length >= 100) throw new Error('Send or review saved entries before adding another offline draft.');
  await putOfflineEntry({ id, ownerId, path, data, createdAt: Date.now(), dependsOn });
  notifyOfflineEntries();
  registerBackgroundSync();
  if (dependsOn && navigator.onLine) void replayOfflineEntries();
  toast.success('Saved to this device. SwineSys will send it when the connection returns.');
  return null;
}

export async function submitTreatmentChange(method: 'PUT' | 'DELETE', recordId: string, revision: number, data: object = {}) {
  const path = '/health/' + encodeURIComponent(recordId);
  const knownRevision = Number.isSafeInteger(revision) && revision >= 0;
  const conditional = knownRevision ? { 'If-Match': '"' + revision + '"' } : undefined;
  const ownerId = offlineOwner;
  if (!knownRevision || !ownerId || !window.isSecureContext || !('indexedDB' in window)) {
    return api.request({ url: path, method, data: method === 'PUT' ? data : undefined, headers: conditional });
  }
  const entries = await listOfflineEntries(ownerId);
  if (entries.some(entry => entry.method && entry.path === path && !entry.review)) {
    throw new Error('This treatment already has a pending change. Sync it or review the result first.');
  }
  const id = crypto.randomUUID();
  if (navigator.onLine) {
    const request = offlineRequest(id, 'create');
    try {
      return await api.request({
        ...request, url: path, method, data: method === 'PUT' ? data : undefined,
        headers: { 'Idempotency-Key': id, ...conditional },
      });
    } catch (error) {
      if (!axios.isAxiosError(error) || axios.isCancel(error) ||
          (error.response && ![502, 503, 504].includes(error.response.status))) throw error;
    }
  }
  if (entries.length >= 100) throw new Error('Send or review saved entries before adding another offline draft.');
  await putOfflineEntry({ id, ownerId, path, method, revision, data, createdAt: Date.now() });
  notifyOfflineEntries();
  registerBackgroundSync();
  toast.success('Saved to this device. SwineSys will send it when the connection returns.');
  return null;
}

export async function replayOfflineEntries() {
  const ownerId = offlineOwner;
  if (!ownerId || draining || !navigator.onLine || !('indexedDB' in window)) return;
  draining = true;
  try {
    const replay = () => syncOfflineEntries(ownerId, async entry => {
      if (ownerId !== offlineOwner) return 401;
      if (!canReplayEntry(entry)) return 400;
      try {
        const response = await api.request({
          ...offlineRequest(entry.id, 'replay'),
          url: entry.path, method: entry.method ?? 'POST',
          data: entry.method === 'DELETE' ? undefined : entry.data,
          headers: {
            'Idempotency-Key': entry.id,
            ...(entry.method ? { 'If-Match': '"' + entry.revision + '"' } : {}),
          },
        });
        return response.status;
      } catch (error) {
        if (axios.isAxiosError(error) && error.response) return error.response.status;
        throw error;
      }
    });
    const finished = navigator.locks ? await navigator.locks.request('swinesys-offline', replay) : await replay();
    if (!finished) registerBackgroundSync();
  } catch {
    registerBackgroundSync();
  } finally {
    draining = false;
    notifyOfflineEntries();
  }
}

window.addEventListener('online', () => void replayOfflineEntries());
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'SWINESYS_ENTRIES_CHANGED') {
      notifyOfflineEntries();
      publishFarmDataUpdate();
    }
  });
}

api.interceptors.request.use((config: AuthenticatedRequest) => {
  if (config.retried && config.authSessionId !== access?.sessionId) {
    throw new axios.CanceledError('Session changed');
  }
  if (access) {
    config.authSessionId = access.sessionId;
    config.headers.set('Authorization', `Bearer ${access.token}`);
    if (config.method === 'get') config.headers.set('X-SwineSys-Cache-Scope', access.sessionId);
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const { method, url } = response.config;
    if (method && ['post', 'put', 'patch', 'delete'].includes(method) &&
      url?.startsWith('/') && !/^\/(?:auth(?:\/|$)|health\/batch-predictions(?:\/|$))/.test(url)) {
      publishFarmDataUpdate();
    }
    return response;
  },
  async (error) => {
    if (axios.isCancel(error)) throw error;

    const request = error.config as AuthenticatedRequest | undefined;
    const current = access;
    if (error.response?.status === 401 && request && current && request.authSessionId === current.sessionId) {
      const sentCurrentToken = request.headers.get('Authorization') === `Bearer ${current.token}`;
      if (!request.retried) {
        try {
          if (!sentCurrentToken || await refreshAccess(current)) {
            request.retried = true;
            return api(request);
          }
        } catch (refreshError) {
          error = refreshError;
        }
      } else if (sentCurrentToken) {
        endSession();
      }
    }

    if (request?.offlineWrite === 'replay' ||
      (request?.offlineWrite === 'create' && (!error.response || [502, 503, 504].includes(error.response.status)))) throw error;

    if (!navigator.onLine) {
      toast.error('You are offline. Showing cached data if available.');
    } else if (error.response?.status === 429) {
      toast.error(authErrorMessage(error, 'Too many requests. Please try again shortly.'), { id: 'auth-rate-limit' });
    } else if (error.response?.status === 403) {
      toast.error('Access Denied: You do not have permission for this action.');
    } else if (error.response?.status === 401) {
      toast.error('Session expired. Please log in again.');
    } else if (error.message === 'Network Error') {
      toast.error('Network Error. Cannot reach the server.');
    } else {
      toast.error(error.response?.data?.error || 'An error occurred while loading data.');
    }
    throw error;
  }
);

export default api;
