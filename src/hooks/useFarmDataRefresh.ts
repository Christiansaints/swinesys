import { useEffect, useEffectEvent } from 'react';
import { onFarmDataUpdate } from '@/lib/farmDataUpdates';

export function useFarmDataRefresh(refresh: () => void) {
  const refreshView = useEffectEvent(refresh);
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = onFarmDataUpdate(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => refreshView(), 100);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);
}
