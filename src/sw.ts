/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';
import { canReplayEntry, listOfflineEntries, SYNC_FARM_ENTRIES, syncOfflineEntries } from './lib/offlineEntries';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string | { url: string; revision: string | null }> };

const cacheName = 'swinesys-farm-reads-v1';
const scopeHeader = 'X-SwineSys-Cache-Scope';
const validScope = (value: string | null) => /^[a-f0-9-]{36}$/i.test(value ?? '');

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), {
  denylist: [/^\/api(?:\/|$)/, /^\/healthz(?:\/|$)/, /^\/farm-staff-quick-reference\.html(?:\?|$)/],
}));

registerRoute(
  ({ sameOrigin, url, request }) => sameOrigin && url.pathname.startsWith('/api/') &&
    !/^\/api\/(?:auth|users|settings|analytics\/(?:search|notifications)|health\/(?:batch-predictions|batch-timeline|batch-health-policy|batches))(?:\/|$)/.test(url.pathname) &&
    request.headers.has('Authorization') && validScope(request.headers.get(scopeHeader)),
  new NetworkFirst({
    cacheName,
    plugins: [
      {
        cacheKeyWillBeUsed: async ({ request }) => {
          const url = new URL(request.url);
          url.searchParams.set('__session', request.headers.get(scopeHeader)!);
          return url.href;
        },
        cacheWillUpdate: async ({ response }) => response.status === 200 ? response : null,
      },
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 24 * 60 * 60 }),
    ],
  }),
);

self.addEventListener('activate', event => {
  event.waitUntil(caches.delete('swinesys-api-cache'));
});

async function notifyViews() {
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    client.postMessage({ type: 'SWINESYS_ENTRIES_CHANGED' });
  }
}

async function replayInBackground() {
  if (!(await listOfflineEntries()).some(entry => !entry.review)) return;
  // A worker must share the refresh lock with tabs to avoid rotating a cookie twice.
  if (!self.navigator.locks) {
    await notifyViews();
    return;
  }
  await self.navigator.locks.request('swinesys-offline', async () => {
    const refresh = await self.navigator.locks.request('swinesys-auth', () =>
      fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' }));
    if (refresh.status === 401) return;
    if (!refresh.ok) throw new Error('Offline replay could not restore authentication');
    const { token } = await refresh.json() as { token: string };
    const authorization = `Bearer ${token}`;
    const profile = await fetch('/api/auth/me', { headers: { Authorization: authorization }, cache: 'no-store' });
    if (profile.status === 401) return;
    if (!profile.ok) throw new Error('Offline replay could not verify ownership');
    const { id } = await profile.json() as { id: string };
    try {
      const complete = await syncOfflineEntries(id, async entry => {
        if (!canReplayEntry(entry)) return 400;
        const response = await fetch(`/api${entry.path}`, {
          method: entry.method ?? 'POST',
          headers: {
            Authorization: authorization, 'Content-Type': 'application/json', 'Idempotency-Key': entry.id,
            ...(entry.method ? { 'If-Match': '"' + entry.revision + '"' } : {}),
          },
          body: entry.method === 'DELETE' ? undefined : JSON.stringify(entry.data),
        });
        await response.body?.cancel().catch(() => {});
        return response.status;
      });
      if (!complete) throw new Error('Offline replay will retry');
    } finally {
      await notifyViews();
    }
  });
}

self.addEventListener('sync', event => {
  const sync = event as ExtendableEvent & { tag: string };
  if (sync.tag === SYNC_FARM_ENTRIES) sync.waitUntil(replayInBackground());
});

self.addEventListener('message', event => {
  const { type, sessionId } = event.data ?? {};
  if (type !== 'SWINESYS_CLEAR_READS' || typeof sessionId !== 'string' || !validScope(sessionId)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const entries = await cache.keys();
    await Promise.all(entries.filter(entry => new URL(entry.url).searchParams.get('__session') === sessionId)
      .map(entry => cache.delete(entry)));
  })());
});
