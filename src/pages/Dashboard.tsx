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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LogOut, Settings, PenLine, BookOpen, ListTodo, CalendarClock, FileText, Bookmark, BarChart3 } from 'lucide-react';
import { AppSplash } from '@/components/common/AppSplash';
import { getTodayKey } from '@/lib/dateUtils';
import { useIsMobile } from '@/hooks/use-mobile';
import { DayBoundaryProvider, useDayBoundary } from '@/contexts/DayBoundaryContext';
import { diaryHasPhotos } from '@/lib/diaryParser';
import logoImage from '@/assets/logo.png';

type DashboardTab = 'flow' | 'journal' | 'tasks' | 'schedule' | 'memos' | 'readLater';

const TAB_ORDER: DashboardTab[] = ['flow', 'journal', 'tasks', 'schedule', 'memos', 'readLater'];

const TAB_CONFIG: Record<DashboardTab, { label: string; icon: typeof PenLine }> = {
  flow: { label: '入力', icon: PenLine },
  journal: { label: '日記', icon: BookOpen },
  tasks: { label: 'タスク', icon: ListTodo },
  schedule: { label: '予定', icon: CalendarClock },
  memos: { label: 'メモ', icon: FileText },
  readLater: { label: 'あとで', icon: Bookmark },
};

function DashboardContent() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loading: authLoading, signOut } = useAuth();
  const { getEntries } = useEntries();
  const { dayBoundaryHour, loading: dbhLoading } = useDayBoundary();
  
  const [entries, setEntries] = useState<Entry[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DashboardTab>('flow');
  const [searchQuery, setSearchQuery] = useState<string | null>(null);
  const isMobile = useIsMobile();
  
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

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  if (authLoading || dbhLoading || (initialLoading && entries.length === 0)) {
    return <AppSplash />;
  }

  if (!user) return null;

  return (
    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DashboardTab)} className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border bg-background">
        <div className="container max-w-4xl mx-auto px-4 flex flex-wrap items-center justify-between gap-x-6">
          <button
            onClick={handleLogoClick}
            className="flex h-14 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="FlowLog 今日の入力へ"
          >
            <img src={logoImage} alt="" decoding="async" className="h-7 w-7" />
            <span className="text-lg font-bold text-foreground hidden sm:block">FlowLog</span>
          </button>

          {/* Desktop tabs: inline on wide screens, a second header row below lg */}
          {!isMobile && (
            <TabsList className="order-last -mb-px h-auto w-full justify-start gap-1 rounded-none bg-transparent p-0 lg:order-none lg:w-auto lg:flex-1">
              {TAB_ORDER.map((tab) => (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className="h-11 rounded-none border-b-2 border-transparent px-3 text-sm font-normal text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-bold data-[state=active]:text-primary data-[state=active]:shadow-none lg:h-14"
                >
                  {TAB_CONFIG[tab].label}
                </TabsTrigger>
              ))}
            </TabsList>
          )}

          <div className="flex items-center gap-1">
            <SearchBar onNavigateToDate={handleSearchNavigate} />
            <Button variant="ghost" size="icon" aria-label="分析" onClick={() => navigate('/analytics')}>
              <BarChart3 className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="設定" onClick={() => navigate('/settings')}>
              <Settings className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="ログアウト" onClick={handleSignOut}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className={`container max-w-4xl mx-auto px-4 py-6 ${isMobile ? 'pb-24' : ''}`}>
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

      {/* Mobile Bottom Tab Bar */}
      {isMobile && (
        <nav aria-label="メイン" className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-background safe-area-bottom">
          <div className="grid h-[3.75rem] grid-cols-6">
            {TAB_ORDER.map((tab) => {
              const config = TAB_CONFIG[tab];
              const Icon = config.icon;
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
                    isActive ? 'font-bold text-primary' : 'text-muted-foreground'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="pt-1">{config.label}</span>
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
