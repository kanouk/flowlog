import { useEffect, useState, useCallback, useMemo, useRef, ReactNode } from 'react';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import { CalendarDays, ArrowLeft, Trophy, Sunrise, Sun, Sunset, Moon, Sparkles, Copy, Check, Camera, FileText } from 'lucide-react';
import { useEntries, Entry, Block } from '@/hooks/useEntries';
import { getTodayKey } from '@/lib/dateUtils';
import { useDayBoundary } from '@/contexts/DayBoundaryContext';
import { DateSelector } from '@/components/flow/DateSelector';
import { useIsMobile } from '@/hooks/use-mobile';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { PhotoDialogContent } from '@/components/common/PhotoDialogContent';
import { parseDiarySections } from '@/lib/diaryParser';
import { BlockListSkeleton } from '@/components/common/BlockListSkeleton';

interface JournalViewProps {
  entries: Entry[];
  selectedDate: string;
  onDateSelect: (date: string) => void;
  blocks?: Block[]; // blocks for photo display
}

// Structured photo marker patterns: {{PHOTO:https://...}} and legacy {{PHOTO:block_id:count}}
const PHOTO_MARKER_PATTERN = /\{\{PHOTO:(https?:\/\/[^}\s]+|[a-zA-Z0-9-]+:\d+)\}\}/g;

function resolvePhotoMarker(value: string, blocksById: Map<string, Block>): string[] | null {
  if (/^https?:\/\//.test(value)) return [value];
  const legacyMatch = value.match(/^([a-zA-Z0-9-]+):(\d+)$/);
  if (!legacyMatch) return null;
  const block = blocksById.get(legacyMatch[1]);
  return block?.images && block.images.length > 0 ? block.images : null;
}

function formatPhotoUrlsForText(urls: string[]): string {
  return `\n\n${urls.join('\n')}\n\n`;
}

function normalizePhotoMarkerPunctuation(text: string): string {
  const marker = String.raw`\{\{PHOTO:(?:https?:\/\/[^}\s]+|[a-zA-Z0-9-]+:\d+)\}\}`;
  const markerGroup = String.raw`((?:${marker}\n\n)+)`;
  return text.replace(new RegExp(`([^\\n])\\n\\n${markerGroup}([。！？!?])(?=\\s|$)`, 'g'), '$1$3\n\n$2');
}

// PhotoMarker component - displays image thumbnails that open a photo dialog
interface PhotoMarkerProps {
  images: string[];
}

function PhotoMarker({ images }: PhotoMarkerProps) {
  if (!images || images.length === 0) return null;
  
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button 
          className={cn(
            "my-3 inline-grid max-w-full gap-2 rounded-lg bg-transparent p-0.5 transition-opacity hover:opacity-95",
            images.length === 1 ? "grid-cols-1" : "grid-cols-2"
          )}
          onClick={(e) => e.stopPropagation()}
          aria-label="写真を拡大表示"
        >
          {images.map((url, i) => (
            <span key={url} className="relative block overflow-hidden rounded-lg bg-background ring-1 ring-border/60">
              <img
                src={url}
                alt={`写真 ${i + 1}`}
                loading="lazy"
                decoding="async"
                className={cn(
                  "object-cover",
                  images.length === 1 ? "max-h-80 w-full max-w-md" : "h-32 w-32 sm:h-40 sm:w-40"
                )}
              />
              {images.length > 1 && i === 0 && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium text-foreground shadow-sm">
                  <Camera className="h-3 w-3" />
                  {images.length}
                </span>
              )}
            </span>
          ))}
        </button>
      </DialogTrigger>
      <PhotoDialogContent className="max-w-2xl">
        <div className={cn(
          "grid gap-2",
          images.length === 1 ? "grid-cols-1" : "grid-cols-2"
        )}>
          {images.map((url, i) => (
            <img
              key={i}
              src={url}
              alt={`写真 ${i + 1}`}
              decoding="async"
              className="w-full rounded-lg object-contain max-h-[70vh]"
            />
          ))}
        </div>
      </PhotoDialogContent>
    </Dialog>
  );
}

// Helper function to render text with structured photo markers replaced by PhotoMarker components
function renderContentWithPhotoMarkers(
  text: string, 
  blocksById: Map<string, Block>
): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match;
  
  // Reset regex state
  PHOTO_MARKER_PATTERN.lastIndex = 0;
  
  while ((match = PHOTO_MARKER_PATTERN.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push(<span key={`text-${lastIndex}`}>{text.substring(lastIndex, match.index)}</span>);
    }
    
    const markerValue = match[1];
    const images = resolvePhotoMarker(markerValue, blocksById);
    
    if (images && images.length > 0) {
      parts.push(<PhotoMarker key={`photo-${match.index}`} images={images} />);
    }
    // If block not found, just skip the marker (don't show anything)
    
    lastIndex = match.index + match[0].length;
  }
  
  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(<span key="text-end">{text.substring(lastIndex)}</span>);
  }
  
  return parts.length > 0 ? parts : [<span key="full">{text}</span>];
}

export function JournalView({ entries, selectedDate, onDateSelect, blocks: externalBlocks = [] }: JournalViewProps) {
  const { getEntry, getBlocksByDate } = useEntries();
  const { dayBoundaryHour } = useDayBoundary();
  
  const [entry, setEntry] = useState<Entry | null>(null);
  const [journalBlocks, setJournalBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const isMobile = useIsMobile();
  const today = getTodayKey(dayBoundaryHour);
  const isToday = selectedDate === today;
  
  // モバイルでは今日の場合はデフォルトでコンテンツを表示
  const [showContent, setShowContent] = useState(isToday);
  
  // Score animation state
  const [displayScore, setDisplayScore] = useState(0);
  const [copied, setCopied] = useState(false);
  const scoreAnimationRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Handle mobile date selection
  const handleMobileDateSelect = (date: string) => {
    onDateSelect(date);
    if (isMobile) {
      setShowContent(true);
    }
  };

  // Handle back to date selection (mobile)
  const handleBackToDateSelection = () => {
    setShowContent(false);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setDisplayScore(0);
    try {
      const [entryData, blocksData] = await Promise.all([
        getEntry(selectedDate),
        getBlocksByDate(selectedDate)
      ]);
      setEntry(entryData);
      setJournalBlocks(blocksData);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, getEntry, getBlocksByDate]);
  
  // Use external blocks if provided, otherwise use internally fetched blocks
  const blocks = externalBlocks.length > 0 ? externalBlocks : journalBlocks;

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Score count-up animation
  useEffect(() => {
    if (entry?.score !== null && entry?.score !== undefined && !loading) {
      const target = entry.score;
      const duration = 1000;
      const steps = 30;
      const increment = target / steps;
      const stepTime = duration / steps;
      let current = 0;
      
      if (scoreAnimationRef.current) {
        clearInterval(scoreAnimationRef.current);
      }
      
      scoreAnimationRef.current = setInterval(() => {
        current = Math.min(current + increment, target);
        setDisplayScore(Math.round(current));
        if (current >= target) {
          if (scoreAnimationRef.current) clearInterval(scoreAnimationRef.current);
        }
      }, stepTime);
      
      return () => {
        if (scoreAnimationRef.current) clearInterval(scoreAnimationRef.current);
      };
    }
  }, [entry?.score, loading]);

  // AI formatted content sections
  const sections = useMemo(() => {
    return parseDiarySections(normalizePhotoMarkerPunctuation(entry?.formatted_content || ''));
  }, [entry?.formatted_content]);

  const formattedDate = format(new Date(selectedDate), 'M月d日（E）', { locale: ja });

  const getScoreStyle = (score: number) => ({ label: score === 100 ? 'パーフェクト！' : '' });

  // Section icon helper
  const getSectionIcon = (title: string) => {
    switch (title) {
      case '朝': return <Sunrise className="h-4 w-4 text-muted-foreground" />;
      case '昼': return <Sun className="h-4 w-4 text-muted-foreground" />;
      case '夕方': return <Sunset className="h-4 w-4 text-muted-foreground" />;
      case '夜': return <Moon className="h-4 w-4 text-muted-foreground" />;
      case '思ったこと': return <FileText className="h-4 w-4 text-muted-foreground" />;
      case '今日の3行まとめ': return <Sparkles className="h-4 w-4 text-muted-foreground" />;
      default: return null;
    }
  };

  // Create a Map of blocks by ID for efficient lookup in photo markers
  const blocksById = useMemo(() => {
    const map = new Map<string, Block>();
    blocks.forEach(b => map.set(b.id, b));
    return map;
  }, [blocks]);

  // Helper function to replace photo markers with URLs for clipboard copy
  const processContentForClipboard = useCallback((content: string): string => {
    PHOTO_MARKER_PATTERN.lastIndex = 0;
    return normalizePhotoMarkerPunctuation(content)
      .replace(PHOTO_MARKER_PATTERN, (match, markerValue) => {
        const urls = resolvePhotoMarker(markerValue, blocksById);
        return urls && urls.length > 0 ? formatPhotoUrlsForText(urls) : match;
      })
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }, [blocksById]);

  // Copy to clipboard
  const handleCopy = useCallback(async () => {
    if (!entry?.formatted_content) return;
    
    try {
      const processedContent = processContentForClipboard(entry.formatted_content);
      await navigator.clipboard.writeText(processedContent);
      setCopied(true);
      toast.success('クリップボードにコピーしました');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('コピーに失敗しました');
    }
  }, [entry?.formatted_content, processContentForClipboard]);

  // Date Header component with score
  const DateHeader = () => {
    const hasScore = entry?.score !== null && entry?.score !== undefined;
    const scoreStyle = hasScore ? getScoreStyle(entry!.score!) : null;

    return (
      <div className="flex items-center gap-2 border-b border-foreground pb-2">
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold text-foreground truncate">
            {isToday ? '今日の日記' : `${formattedDate}の日記`}
          </h2>
        </div>
        
        {/* Copy Button */}
        {entry?.formatted_content && (
          <Button
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            aria-label="日記をコピー"
            className="text-muted-foreground hover:text-foreground"
          >
            {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
          </Button>
        )}
        
        {/* Score Badge with Animation */}
        {hasScore && scoreStyle && (
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm font-bold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="スコアの内訳を見る"
              >
                <Trophy className="h-4 w-4 text-muted-foreground" />
                <span className="tabular-nums">{displayScore}点</span>
                {scoreStyle.label && <span className="text-xs font-medium">{scoreStyle.label}</span>}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4" align="end">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-muted-foreground" />
                  <span className="font-semibold">今日のスコア: {entry!.score}点</span>
                </div>
                {entry?.score_details && (
                  <div className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {entry.score_details}
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>
    );
  };

  // Journal Content component - プレーンなデザイン
  const JournalContent = () => {
    return (
      <>
        {loading ? (
          <BlockListSkeleton rows={3} />
        ) : !entry?.formatted_content ? (
          <div className="border-b border-border py-12 text-center">
            <p className="text-muted-foreground">日記がまだ生成されていません</p>
            <p className="text-sm text-muted-foreground mt-1">
              入力タブで出来事を記録すると、自動的に日記が生成されます
            </p>
          </div>
        ) : (
          <div>
            {sections.map((section, index) => (
              <div 
                key={index} 
                className="border-b border-border py-5"
              >
                <h4 className="mb-2 flex items-center gap-2 text-[13px] font-bold tracking-wide text-foreground">
                  {getSectionIcon(section.title)}
                  {section.title}
                </h4>
                <div className="max-w-none text-[15px] text-foreground">
                  {section.body.split('\n').map((line, i) => {
                    const processedLine = line.replace(/^[-*]\s*/, '• ');
                    const hasPhotoMarker = PHOTO_MARKER_PATTERN.test(processedLine);
                    PHOTO_MARKER_PATTERN.lastIndex = 0; // Reset regex
                    
                    return (
                      <p key={i} className="mb-2 last:mb-0 leading-loose">
                        {hasPhotoMarker 
                          ? renderContentWithPhotoMarkers(processedLine, blocksById)
                          : processedLine
                        }
                      </p>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  };

  // Mobile: Step-based UI
  if (isMobile) {
    return showContent ? (
      <div className="space-y-4">
        {/* Back button */}
        <button 
          onClick={handleBackToDateSelection}
          className="flex h-11 items-center gap-2 rounded-md font-bold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="text-sm font-medium">日付を選択</span>
        </button>
        
        {/* Date Header and Content */}
        <DateHeader />
        <JournalContent />
      </div>
    ) : (
      <div className="space-y-4">
        {/* Date selection header */}
        <div className="flex items-center gap-2 border-b border-foreground pb-2">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className="text-[13px] font-bold tracking-wide">日付を選択してください</span>
        </div>
        
        {/* Date Selector */}
        <DateSelector 
          entries={entries} 
          onSelect={handleMobileDateSelect}
          selectedDate={selectedDate}
        />
      </div>
    );
  }

  // Desktop: Title full-width, then two-column layout
  return (
    <div className="space-y-6">
      {/* Title Card - Full width */}
      <DateHeader />
      
      {/* Two-column layout */}
      <div className="grid md:grid-cols-[240px_1fr] gap-8 w-full overflow-hidden items-start">
        {/* Date List Sidebar */}
        <aside className="h-fit max-w-[240px] overflow-hidden self-start">
          <div className="sticky top-20 md:top-6">
            <div className="mb-4 flex items-center gap-2 border-b border-border pb-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              <span className="text-[13px] font-bold tracking-wide">日付一覧</span>
            </div>
            <DateSelector 
              entries={entries} 
              onSelect={onDateSelect}
              selectedDate={selectedDate}
            />
          </div>
        </aside>

        {/* Journal Content */}
        <div className="min-w-0 overflow-hidden">
          <JournalContent />
        </div>
      </div>
    </div>
  );
}
