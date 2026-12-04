import { useEffect, useState } from 'react';
import { useEntries } from '@/hooks/useEntries';
import { onBlocksChanged } from '@/lib/blockEvents';
import { isPastSchedule } from '@/lib/scheduleStatus';

export interface NavCounts {
  /** 未完了のタスク */
  tasks?: number;
  /** これからの予定 */
  schedule?: number;
  /** 未読の「あとで」 */
  readLater?: number;
}

/** Each list loads at most this many blocks, so a count that reaches it is shown as "200+". */
export const NAV_COUNT_LIMIT = 200;

/** What is still waiting in each list, for the navigation. Uses the same rules as the lists themselves. */
export function useNavCounts(enabled: boolean): NavCounts {
  const { getBlocksByCategory } = useEntries();
  const [counts, setCounts] = useState<NavCounts>({});

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: number | undefined;

    const load = async () => {
      try {
        const [tasks, schedules, later] = await Promise.all([
          getBlocksByCategory('task', { limit: NAV_COUNT_LIMIT }),
          getBlocksByCategory('schedule', { limit: NAV_COUNT_LIMIT }),
          getBlocksByCategory('read_later', { limit: NAV_COUNT_LIMIT, includeCompleted: true }),
        ]);
        if (cancelled) return;
        const now = new Date();
        setCounts({
          tasks: tasks.filter(block => !block.is_done).length,
          schedule: schedules.filter(block => !isPastSchedule(block, now)).length,
          readLater: later.filter(block => !block.is_done).length,
        });
      } catch (error) {
        // The counts are a convenience; the lists themselves report load failures.
        console.error('Failed to load navigation counts:', error);
      }
    };

    load();
    const stop = onBlocksChanged(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(load, 400);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stop();
    };
  }, [enabled, getBlocksByCategory]);

  return counts;
}
