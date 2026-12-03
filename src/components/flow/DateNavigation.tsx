import { format, addDays, subDays, isToday as isTodayFn, isFuture } from 'date-fns';
import { ja } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Camera } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { useState } from 'react';
import { getTodayKey } from '@/lib/dateUtils';
import { useDayBoundary } from '@/contexts/DayBoundaryContext';

interface DateNavigationProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
  datesWithEntries?: string[];
  datesWithPhotos?: string[];
}

export function DateNavigation({ selectedDate, onDateChange, datesWithEntries = [], datesWithPhotos = [] }: DateNavigationProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { dayBoundaryHour } = useDayBoundary();
  const today = getTodayKey(dayBoundaryHour);
  const isToday = selectedDate === today;
  
  const selectedDateObj = new Date(selectedDate);

  const handlePrevDay = () => {
    const prevDate = subDays(selectedDateObj, 1);
    onDateChange(format(prevDate, 'yyyy-MM-dd'));
  };

  const handleNextDay = () => {
    const nextDate = addDays(selectedDateObj, 1);
    // 未来の日付は許可しない
    if (!isFuture(nextDate) || isTodayFn(nextDate)) {
      onDateChange(format(nextDate, 'yyyy-MM-dd'));
    }
  };

  const handleToday = () => {
    onDateChange(today);
  };

  const handleCalendarSelect = (date: Date | undefined) => {
    if (date) {
      onDateChange(format(date, 'yyyy-MM-dd'));
      setCalendarOpen(false);
    }
  };

  // 次の日ボタンを無効にするか
  const isNextDisabled = isToday;

  // 日付フォーマット
  const formattedDate = format(selectedDateObj, 'M月d日（E）', { locale: ja });

  return (
    <div className="flex w-full items-center">
      <button onClick={handlePrevDay} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:text-muted-foreground/40" aria-label="前日">
        <ChevronLeft className="h-5 w-5" />
      </button>

      {/* 中央エリア：日付表示（カレンダー付き） */}
      <div className="flex min-w-0 flex-1 items-center justify-center">
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <button
              className="flex h-11 items-baseline gap-2 rounded-lg px-3 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="カレンダー"
            >
              {isToday ? (
                <>
                  <span className="self-center text-[17px] font-bold text-primary">今日</span>
                  <span className="self-center text-sm text-muted-foreground">{formattedDate}</span>
                </>
              ) : (
                <span className="self-center text-[17px] font-bold text-foreground">{formattedDate}</span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="center">
            <Calendar
              mode="single"
              selected={selectedDateObj}
              datesWithPhotos={datesWithPhotos}
              onSelect={handleCalendarSelect}
              disabled={(date) => isFuture(date) && !isTodayFn(date)}
              locale={ja}
              modifiers={{
                hasEntry: datesWithEntries.map(d => new Date(d)),
              }}
              modifiersClassNames={{
                hasEntry: 'has-entry',
              }}
              className="pointer-events-auto"
            />
            <div className="flex items-center justify-center gap-4 border-t border-border px-3 py-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" />投稿あり</span>
              <span className="flex items-center gap-1.5"><Camera className="h-3 w-3" aria-hidden="true" />写真あり</span>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <button onClick={handleNextDay} disabled={isNextDisabled} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:text-muted-foreground/40" aria-label="次日">
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* 今日に戻るボタン（過去日のみ表示） */}
      {!isToday && (
        <button
          onClick={handleToday}
          className="ml-1 flex h-11 flex-shrink-0 items-center whitespace-nowrap rounded-lg px-2 text-sm font-bold text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="hidden sm:inline">今日に戻る</span>
          <span className="sm:hidden">今日</span>
        </button>
      )}
    </div>
  );
}
