const updates = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('swinesys-farm-data');

export function publishFarmDataUpdate() {
  updates?.postMessage('changed');
}

export function onFarmDataUpdate(listener: () => void) {
  updates?.addEventListener('message', listener);
  window.addEventListener('focus', listener);
  return () => {
    updates?.removeEventListener('message', listener);
    window.removeEventListener('focus', listener);
  };
}
