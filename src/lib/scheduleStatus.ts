import type { Block } from '@/hooks/useEntries';

export const startOfDay = (date: Date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const getScheduleEndDate = (block: Block): Date | null => {
  if (block.ends_at) return new Date(block.ends_at);
  if (block.starts_at) return new Date(block.starts_at);
  return null;
};

export const isPastSchedule = (block: Block, now: Date): boolean => {
  const end = getScheduleEndDate(block);
  if (!end) return false;

  // 終日予定は終了日を当日いっぱい有効として扱う
  if (block.is_all_day) {
    return startOfDay(end) < startOfDay(now);
  }

  return end < now;
};
