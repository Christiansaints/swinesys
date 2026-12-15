import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { listOfflineEntries, removeOfflineEntry, type OfflineEntry } from '@/lib/offlineEntries';
import { offlineEntriesEvent, replayOfflineEntries } from '@/services/api';
import { Link } from 'react-router-dom';

export default function OfflineEntryStatus() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<OfflineEntry[]>([]);
  const ownerId = user?.id;

  useEffect(() => {
    if (!ownerId || !('indexedDB' in window)) return;
    let active = true;
    const read = () => {
      listOfflineEntries(ownerId).then(rows => { if (active) setEntries(rows); }).catch(() => {});
    };
    read();
    window.addEventListener(offlineEntriesEvent, read);
    return () => {
      active = false;
      window.removeEventListener(offlineEntriesEvent, read);
    };
  }, [ownerId]);

  const owned = entries.filter(entry => entry.ownerId === ownerId);
  if (!owned.length) return null;
  const pending = owned.filter(entry => !entry.review).length;
  const dependent = owned.filter(entry => !entry.review && entry.dependsOn).length;
  const reviews = owned.filter(entry => entry.review);

  function download(entry: OfflineEntry) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(entry.data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `swinesys-draft-${entry.id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="rounded-lg border bg-background p-3 text-sm" aria-label="Offline farm entries">
      {pending > 0 && <div className="flex flex-wrap items-center gap-2">
        <p role="status">{pending} farm {pending === 1 ? 'entry waiting' : 'entries waiting'} to sync.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void replayOfflineEntries()}>Sync now</Button>
      </div>}
      {dependent > 0 && <p>{dependent} waiting for the linked weaning record to sync first.</p>}
      {reviews.length > 0 && <>
        <p role="status">Some saved entries need review. Check the farm records before submitting them again.</p>
        <ul className="mt-2 space-y-2">
          {reviews.map(entry => <li key={entry.id} className="flex flex-wrap items-center gap-2">
            <span className="capitalize">{entry.path.slice(1).replaceAll(/[-/]/g, ' ')} · {new Date(entry.createdAt).toLocaleString()}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => download(entry)}>Download draft</Button>
            {entry.method && <Link className="text-primary underline" to={'/health?record=' + encodeURIComponent(entry.path.split('/').at(-1) ?? '')}>
              Review current treatment
            </Link>}
            <Button type="button" variant="ghost" size="sm" onClick={() => {
              if (window.confirm('Remove this saved draft from this device?')) {
                void removeOfflineEntry(entry.id).then(() => {
                  setEntries(rows => rows.filter(row => row.id !== entry.id));
                  void replayOfflineEntries();
                });
              }
            }}>Remove draft</Button>
          </li>)}
        </ul>
      </>}
    </section>
  );
}
