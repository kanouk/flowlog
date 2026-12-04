import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useEntries, Entry } from '@/hooks/useEntries';
import { FlowView } from '@/components/flow/FlowView';
import { JournalView } from '@/components/stock/JournalView';
import { TasksView } from '@/components/stock/TasksView';
import { ScheduleView } from '@/components/stock/ScheduleView';
import { MemosView } from '@/components/stock/MemosView';
import { ReadLaterView } from '@/components/stock/ReadLaterView';
import { SearchBar } from '@/components/search/SearchBar';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Settings, PenLine, BookOpen, BarChart3, MoreHorizontal, type LucideIcon } from 'lucide-react';
import { CATEGORY_CONFIG } from '@/lib/categoryUtils';
import { useNavCounts, NAV_COUNT_LIMIT, type NavCounts } from '@/hooks/useNavCounts';
import { Logo } from '@/components/common/Logo';
import { cn } from '@/lib/utils';
import { AppSplash } from '@/components/common/AppSplash';
import { getTodayKey } from '@/lib/dateUtils';
import { useIsMobile } from '@/hooks/use-mobile';
import { DayBoundaryProvider, useDayBoundary } from '@/contexts/DayBoundaryContext';
import { diaryHasPhotos } from '@/lib/diaryParser';

type DashboardTab = 'flow' | 'journal' | 'tasks' | 'schedule' | 'memos' | 'readLater';

/** 入力は書く場所（入口）。残りの5つは、書いたものを使う・見る場所。 */
const PLACE_TABS: Exclude<DashboardTab, 'flow'>[] = ['journal', 'tasks', 'schedule', 'memos', 'readLater'];

const PLACE_CONFIG: Record<Exclude<DashboardTab, 'flow'>, { label: string; icon: LucideIcon; color: string; count?: keyof NavCounts; countLabel?: string }> = {
  // 日記は出来事から作られるので、出来事の色を使う
  journal: { label: '日記', icon: BookOpen, color: CATEGORY_CONFIG.event.color },
  tasks: { label: CATEGORY_CONFIG.task.label, icon: CATEGORY_CONFIG.task.icon, color: CATEGORY_CONFIG.task.color, count: 'tasks', countLabel: '未完了' },
  schedule: { label: CATEGORY_CONFIG.schedule.label, icon: CATEGORY_CONFIG.schedule.icon, color: CATEGORY_CONFIG.schedule.color, count: 'schedule', countLabel: 'これから' },
  memos: { label: CATEGORY_CONFIG.thought.label, icon: CATEGORY_CONFIG.thought.icon, color: CATEGORY_CONFIG.thought.color },
  readLater: { label: CATEGORY_CONFIG.read_later.label, icon: CATEGORY_CONFIG.read_later.icon, color: CATEGORY_CONFIG.read_later.color, count: 'readLater', countLabel: '未読' },
};

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function DashboardContent() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { getEntries } = useEntries();
  const { dayBoundaryHour, loading: dbhLoading } = useDayBoundary();
  
  const [entries, setEntries] = useState<Entry[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>('flow');
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const navCounts = useNavCounts(!!user && !isMobile);
  
  const today = getTodayKey(dayBoundaryHour);
  const selectedDate = searchParams.get('date') || today;
  const targetBlockId = searchParams.get('block');

  const datesWithEntries = useMemo(() => {
    return entries.map(e => e.date);
  }, [entries]);

  const datesWithPhotos = useMemo(() => entries.filter(e => diaryHasPhotos(e.formatted_content)).map(e => e.date), [entries]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    let cancelled = false;

    async function loadEntries() {
      if (!user) return;
      try {
        const data = await getEntries();
        if (!cancelled) {
          setEntries(data);
        }
      } catch (error) {
        console.error('Failed to load dashboard entries:', error);
      } finally {
        if (!cancelled) {
          setInitialLoading(false);
        }
      }
    }

    loadEntries();

    return () => {
      cancelled = true;
    };
  }, [user, getEntries]);

  const handleDateSelect = (date: string) => {
    if (date === today) {
      setSearchParams({});
    } else {
      setSearchParams({ date });
    }
  };

  const handleNavigateToDate = (targetDate: string) => {
    if (targetDate === today) {
      setSearchParams({});
    } else {
      setSearchParams({ date: targetDate });
    }
  };

  const handleLogoClick = () => {
    setSearchParams({});
    setActiveTab('flow');
  };

  const handleSearchNavigate = (targetDate: string, tab?: string, blockId?: string, query?: string) => {
    const params: Record<string, string> = {};
    if (targetDate !== today) {
      params.date = targetDate;
    }
    if (blockId) {
      params.block = blockId;
    }
    setSearchParams(params);
    if (tab) {
      setActiveTab(tab as DashboardTab);
    }
    if (query) {
      setSearchQuery(query);
    }
  };

  const handleBlockScrolled = () => {
    const newParams = new URLSearchParams(searchParams);
    newParams.delete('block');
    setSearchParams(newParams);
  };

  if (authLoading || dbhLoading || (initialLoading && entries.length === 0)) {
    return <AppSplash />;
  }

  if (!user) return null;

  return (
    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DashboardTab)} className="min-h-screen bg-background md:flex">
      {/* PC: 左ペイン */}
      {!isMobile && (
        <nav aria-label="メイン" className="sticky top-0 flex h-screen w-60 flex-shrink-0 flex-col gap-1 overflow-y-auto border-r border-border px-3 pb-4 pt-5">
          <button
            onClick={handleLogoClick}
            className={cn('flex h-10 items-center gap-2 rounded-md px-3', focusRing)}
            aria-label="FlowLog 今日の入力へ"
          >
            <Logo className="h-7 w-7" />
            <span className="text-lg font-bold text-foreground">FlowLog</span>
          </button>

          <div className="mx-1 mb-1 mt-3">
            <SearchBar onNavigateToDate={handleSearchNavigate} />
          </div>

          <button
            onClick={() => setActiveTab('flow')}
            aria-current={activeTab === 'flow' ? 'page' : undefined}
            className={cn(
              'mt-3 flex h-12 items-center gap-2.5 rounded-lg px-2 text-[15px] font-bold transition-colors',
              focusRing,
              activeTab === 'flow' ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
            )}
          >
            <span className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <PenLine className="h-4 w-4" aria-hidden="true" />
            </span>
            入力
          </button>

          <div className="mx-1 my-2 h-px bg-border" />

          {PLACE_TABS.map((tab) => {
            const config = PLACE_CONFIG[tab];
            const Icon = config.icon;
            const isActive = activeTab === tab;
            const count = config.count ? navCounts[config.count] : undefined;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex h-10 items-center gap-2.5 rounded-lg px-3 text-left text-sm transition-colors',
                  focusRing,
                  isActive ? 'bg-muted font-bold text-foreground' : 'text-foreground hover:bg-muted/60',
                )}
              >
                <Icon className={cn('h-[18px] w-[18px]', config.color)} aria-hidden="true" />
                <span className="flex-1">{config.label}</span>
                {!!count && (
                  <span className="text-xs font-normal tabular-nums text-muted-foreground" aria-label={`${config.countLabel} ${count}件`}>
                    {count >= NAV_COUNT_LIMIT ? `${NAV_COUNT_LIMIT}+` : count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="min-h-6 flex-1" />
          <div className="mx-1 mb-1 h-px bg-border" />

          <button
            onClick={() => navigate('/analytics')}
            className={cn('flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground', focusRing)}
          >
            <BarChart3 className="h-[18px] w-[18px]" aria-hidden="true" />
            分析
          </button>
          <button
            onClick={() => navigate('/settings')}
            className={cn('flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground', focusRing)}
          >
            <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
            設定
          </button>
        </nav>
      )}

      <div className="min-w-0 flex-1">
        {/* スマホ: 上のバー */}
        {isMobile && (
          <header className="sticky top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-background pl-4 pr-1">
            <button
              onClick={handleLogoClick}
              className={cn('flex h-11 items-center rounded-md', focusRing)}
              aria-label="FlowLog 今日の入力へ"
            >
              <Logo className="h-7 w-7" />
            </button>
            <div className="flex items-center">
              <SearchBar onNavigateToDate={handleSearchNavigate} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="分析・設定" className="h-11 w-11">
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-40">
                  <DropdownMenuItem className="min-h-11 gap-2" onSelect={() => navigate('/analytics')}>
                    <BarChart3 className="h-4 w-4" aria-hidden="true" />
                    分析
                  </DropdownMenuItem>
                  <DropdownMenuItem className="min-h-11 gap-2" onSelect={() => navigate('/settings')}>
                    <Settings className="h-4 w-4" aria-hidden="true" />
                    設定
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
        )}

        <main className={`container mx-auto max-w-4xl px-4 py-6 ${isMobile ? 'pb-24' : 'md:px-8'}`}>
        <TabsContent value="flow" className="mt-0">
          <FlowView 
            selectedDate={selectedDate} 
            onNavigateToDate={handleNavigateToDate}
            onDateChange={handleDateSelect}
            datesWithEntries={datesWithEntries}
            datesWithPhotos={datesWithPhotos}
            targetBlockId={targetBlockId}
            onBlockScrolled={handleBlockScrolled}
            searchQuery={searchQuery}
            onSearchCleared={() => setSearchQuery(null)}
          />
        </TabsContent>

        <TabsContent value="journal" className="mt-0">
          <JournalView 
            entries={entries}
            selectedDate={selectedDate}
            onDateSelect={handleDateSelect}
          />
        </TabsContent>

        <TabsContent value="tasks" className="mt-0">
          <TasksView
            targetBlockId={targetBlockId}
            onBlockScrolled={handleBlockScrolled}
            onSearchCleared={() => setSearchQuery(null)}
          />
        </TabsContent>

        <TabsContent value="schedule" className="mt-0">
          <ScheduleView
            targetBlockId={targetBlockId}
            onBlockScrolled={handleBlockScrolled}
            onSearchCleared={() => setSearchQuery(null)}
          />
        </TabsContent>

        <TabsContent value="memos" className="mt-0">
          <MemosView
            targetBlockId={targetBlockId}
            onBlockScrolled={handleBlockScrolled}
            onSearchCleared={() => setSearchQuery(null)}
          />
        </TabsContent>

        <TabsContent value="readLater" className="mt-0">
          <ReadLaterView
            targetBlockId={targetBlockId}
            onBlockScrolled={handleBlockScrolled}
            onSearchCleared={() => setSearchQuery(null)}
          />
        </TabsContent>
        </main>
      </div>

      {/* スマホ: 下のバー。左端が入力、残りが使う場所 */}
      {isMobile && (
        <nav aria-label="メイン" className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background safe-area-bottom">
          <div className="grid h-16 grid-cols-[4.75rem_repeat(5,minmax(0,1fr))]">
            <button
              onClick={() => setActiveTab('flow')}
              aria-current={activeTab === 'flow' ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-1 border-r border-border text-[11px] leading-none transition-colors',
                focusRing, 'focus-visible:ring-inset',
                activeTab === 'flow' ? 'bg-primary/10 font-bold text-primary' : 'font-bold text-foreground',
              )}
            >
              <span className="flex h-[26px] w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <PenLine className="h-4 w-4" aria-hidden="true" />
              </span>
              入力
            </button>
            {PLACE_TABS.map((tab) => {
              const config = PLACE_CONFIG[tab];
              const Icon = config.icon;
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 border-t-2 text-[11px] leading-none transition-colors',
                    focusRing, 'focus-visible:ring-inset',
                    isActive ? 'border-foreground font-bold text-foreground' : 'border-transparent text-muted-foreground',
                  )}
                >
                  <Icon className={cn('h-[22px] w-[22px]', config.color)} aria-hidden="true" />
                  {config.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </Tabs>
  );
}

export default function Dashboard() {
  return (
    <DayBoundaryProvider>
      <DashboardContent />
    </DayBoundaryProvider>
  );
}
