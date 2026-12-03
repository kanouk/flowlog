import { useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { Loader2, ExternalLink, Sparkles, RefreshCw, FileText, Circle, CheckCircle2, AlertCircle, CloudDownload } from 'lucide-react';
import { useEntries, Block, UrlMetadata } from '@/hooks/useEntries';
import { formatTimeWithDayBoundary, formatDisplayDateJST, formatTimeJST, formatDateJST, parseTimestamp } from '@/lib/dateUtils';
import { useDayBoundary } from '@/contexts/DayBoundaryContext';
import { BlockTag } from '@/lib/categoryUtils';
import { useCustomTags } from '@/hooks/useCustomTags';
import { StockFilterPanel } from './StockFilterPanel';
import { StockEmpty, StockHeader, TagText, stockImageGridClass, stockMetaClass, stockRowClass } from './StockLayout';
import { QuickAddModal } from './QuickAddModal';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTargetBlockHighlight } from '@/hooks/useTargetBlockHighlight';
import { useExternalSync } from '@/hooks/useExternalSync';
import { BlockListSkeleton } from '@/components/common/BlockListSkeleton';

type TagFilter = 'all' | BlockTag | string;
type ReadFilter = 'all' | 'unread' | 'read';

interface ReadLaterViewProps {
  targetBlockId?: string | null;
  onBlockScrolled?: () => void;
  onSearchCleared?: () => void;
}

/**
 * URLを検出して返す
 */
function extractFirstUrl(text: string): string | null {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const match = text.match(urlRegex);
  return match ? match[0] : null;
}

/**
 * URLを自動リンク化
 */
function linkifyContent(text: string): ReactNode {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  
  return parts.map((part, i) => {
    if (urlRegex.test(part)) {
      // Reset regex lastIndex
      urlRegex.lastIndex = 0;
      return (
        <a 
          key={i} 
          href={part} 
          target="_blank" 
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-foreground underline underline-offset-2 hover:text-primary"
        >
          {part}
          <ExternalLink className="h-3 w-3 inline-block" />
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function ReadLaterView({ targetBlockId, onBlockScrolled, onSearchCleared }: ReadLaterViewProps) {
  const { dayBoundaryHour } = useDayBoundary();
  const { getBlocksByCategory, summarizeUrl, updateBlock } = useEntries();
  const { customTags } = useCustomTags();
  const { syncRaindrop, hasRaindropToken } = useExternalSync();
  
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [summarizingIds, setSummarizingIds] = useState<Set<string>>(new Set());
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [showAddModal, setShowAddModal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBlocksByCategory('read_later', { limit: 200, includeCompleted: true });
      setBlocks(data);
    } finally {
      setLoading(false);
    }
  }, [getBlocksByCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Diff sync from Raindrop when tab opens (after initial load completes)
  useEffect(() => {
    if (loading) return; // Wait for initial load
    let cancelled = false;
    (async () => {
      const connected = await hasRaindropToken();
      if (connected && !cancelled) {
        const result = await syncRaindrop('diff');
        if (result?.imported && result.imported > 0 && !cancelled) {
          // Re-fetch with latest loadData reference
          const data = await getBlocksByCategory('read_later', { limit: 200, includeCompleted: true });
          if (!cancelled) {
            setBlocks(data);
          }
        }
      }
    })();
    return () => { cancelled = true; };
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  useTargetBlockHighlight({
    targetBlockId,
    enabled: !loading && blocks.length > 0,
    onTargetHandled: onBlockScrolled,
    onHighlightCleared: onSearchCleared,
  });

  const filteredBlocks = useMemo(() => {
    let result = blocks;
    
    // Tag filter
    if (tagFilter !== 'all') {
      result = result.filter(b => b.tag === tagFilter);
    }
    
    // Read filter
    if (readFilter === 'read') {
      result = result.filter(b => b.is_done);
    } else if (readFilter === 'unread') {
      result = result.filter(b => !b.is_done);
    }
    
    return result;
  }, [blocks, tagFilter, readFilter]);

  const handleSummarize = useCallback(async (blockId: string, url: string) => {
    setSummarizingIds(prev => new Set(prev).add(blockId));
    try {
      const result = await summarizeUrl(blockId, url);
      if (result) {
        // Update local state with the new metadata
        setBlocks(prev => prev.map(b => 
          b.id === blockId 
            ? { ...b, url_metadata: result }
            : b
        ));
      } else {
        // summarizeUrl returned null - store error state locally
        const errorMetadata: UrlMetadata = {
          url,
          title: '',
          summary: '',
          fetched_at: new Date().toISOString(),
          error: true,
          error_message: 'サマリーを取得できませんでした'
        };
        setBlocks(prev => prev.map(b => 
          b.id === blockId 
            ? { ...b, url_metadata: errorMetadata }
            : b
        ));
      }
    } finally {
      setSummarizingIds(prev => {
        const next = new Set(prev);
        next.delete(blockId);
        return next;
      });
    }
  }, [summarizeUrl]);

  const handleToggleRead = useCallback(async (blockId: string, newIsDone: boolean) => {
    setTogglingIds(prev => new Set(prev).add(blockId));
    try {
      const result = await updateBlock(blockId, { 
        is_done: newIsDone,
        done_at: newIsDone ? new Date().toISOString() : null
      });
      if (result) {
        setBlocks(prev => prev.map(b => 
          b.id === blockId 
            ? { ...b, is_done: newIsDone, done_at: newIsDone ? new Date().toISOString() : null }
            : b
        ));
      }
    } finally {
      setTogglingIds(prev => {
        const next = new Set(prev);
        next.delete(blockId);
        return next;
      });
    }
  }, [updateBlock]);

  const handleTagChange = (value: string | null) => {
    setTagFilter(value || 'all');
  };

  const unreadCount = blocks.filter(b => !b.is_done).length;
  const readCount = blocks.filter(b => b.is_done).length;

  if (loading) {
    return <BlockListSkeleton rows={5} />;
  }

  return (
    <div>
      <StockHeader
        title="あとで"
        summary={`${filteredBlocks.length}件表示 / 未読 ${unreadCount}件・既読 ${readCount}件`}
        onAdd={() => setShowAddModal(true)}
      />

      <StockFilterPanel
        tagFilter={tagFilter}
        onTagChange={handleTagChange}
        customTags={customTags}
        stateFilter={{
          value: readFilter,
          onChange: value => setReadFilter(value as ReadFilter),
          options: [
            { value: 'all', label: 'すべて' },
            { value: 'unread', label: '未読' },
            { value: 'read', label: '既読' },
          ],
        }}
        onClear={() => { setReadFilter('all'); setTagFilter('all'); }}
      />

      {/* Read Later List */}
      {filteredBlocks.length === 0 ? (
        <StockEmpty
          title={tagFilter !== 'all' || readFilter !== 'all' ? '該当するものがありません' : 'まだ何もありません'}
          hint="入力タブで「あとで」を追加すると、ここに表示されます"
        />
      ) : (
        <div>
          {filteredBlocks.map((block) => {
            const hasContent = block.content && block.content.trim().length > 0;
            const hasImages = block.images && block.images.length > 0;
            const extractedUrl = hasContent ? extractFirstUrl(block.content!) : null;
            const isSummarizing = summarizingIds.has(block.id);
            const hasUrlMetadata = block.url_metadata !== null;
            const isToggling = togglingIds.has(block.id);
            
            return (
              <div 
                key={block.id} 
                id={`block-${block.id}`}
                className={cn(stockRowClass, "transition-opacity", block.is_done && "opacity-60")}
              >
                <div className="flex items-start gap-3">
                  {/* Read/Unread Toggle Button */}
                  <button
                    onClick={() => handleToggleRead(block.id, !block.is_done)}
                    disabled={isToggling}
                    aria-pressed={block.is_done}
                    className={cn(
                      "inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      block.is_done 
                        ? "border-transparent bg-muted text-muted-foreground hover:text-foreground" 
                        : "border-input font-bold text-foreground hover:bg-accent"
                    )}
                  >
                    {isToggling ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : block.is_done ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                    {block.is_done ? '既読' : '未読'}
                  </button>
                  
                  <div className="min-w-0 flex-1">
                    {hasContent && (
                      <p className={cn(
                        "text-foreground leading-relaxed whitespace-pre-wrap break-anywhere",
                        block.is_done && "line-through"
                      )}>
                        {linkifyContent(block.content!)}
                      </p>
                    )}
                    
                    {/* URL Summary Section */}
                    {hasUrlMetadata && block.url_metadata && !block.url_metadata.error && (
                      <div className="mt-3 rounded-lg bg-muted/60 p-3">
                        <div className="flex items-start gap-2 mb-2">
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="text-sm font-medium text-foreground line-clamp-2">
                            {block.url_metadata.title}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                          {block.url_metadata.summary}
                        </p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs text-muted-foreground">
                            {formatDateJST(block.url_metadata.fetched_at)} {formatTimeJST(block.url_metadata.fetched_at)} に取得
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() => handleSummarize(block.id, block.url_metadata!.url)}
                            disabled={isSummarizing}
                          >
                            {isSummarizing ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <>
                                <RefreshCw className="h-3 w-3 mr-1" />
                                再取得
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                    
                    {/* URL Summary Error State */}
                    {hasUrlMetadata && block.url_metadata?.error && (
                      <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                        <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
                        <span>{block.url_metadata.error_message || 'サマリーを取得できませんでした'}</span>
                        {extractedUrl && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-5 px-2 text-xs text-muted-foreground hover:text-foreground ml-auto"
                            onClick={() => handleSummarize(block.id, extractedUrl)}
                            disabled={isSummarizing}
                          >
                            {isSummarizing ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <>
                                <RefreshCw className="h-3 w-3 mr-1" />
                                再試行
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    )}
                    
                    {/* Summarize Button for URLs without metadata (only if no error either) */}
                    {!hasUrlMetadata && extractedUrl && (
                      <div className="mt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSummarize(block.id, extractedUrl)}
                          disabled={isSummarizing}
                          className="gap-1"
                        >
                          {isSummarizing ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              要約を取得中...
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-4 w-4" />
                              要約
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                    
                    {hasImages && (
                      <div className={stockImageGridClass(block.images!.length, !!hasContent)}>
                        {block.images!.map((url, i) => (
                          <img
                            key={i}
                            src={url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="w-full aspect-square object-cover rounded-md border border-border"
                          />
                        ))}
                      </div>
                    )}
                    
                    <div className={stockMetaClass}>
                      <TagText tag={block.tag} customTags={customTags} />
                      <span className="tabular-nums">
                        {formatDisplayDateJST(block.occurred_at, dayBoundaryHour)} {formatTimeWithDayBoundary(block.occurred_at, dayBoundaryHour)}
                      </span>
                      {block.url_metadata?.source === 'raindrop' && (
                        <span className="inline-flex items-center gap-1">
                          <CloudDownload className="h-3 w-3" />
                          Raindrop
                        </span>
                      )}
                      {block.is_done && block.done_at && (
                        <span className="tabular-nums">
                          既読 {formatDateJST(block.done_at)} {formatTimeJST(block.done_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 追加モーダル */}
      <QuickAddModal
        open={showAddModal}
        onOpenChange={setShowAddModal}
        category="read_later"
        onBlockAdded={(block) => {
          setBlocks(prev => {
            const updated = [block, ...prev];
            return updated.sort((a, b) => 
              parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime()
            );
          });
        }}
      />
    </div>
  );
}
