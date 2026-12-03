import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, ChevronRight } from 'lucide-react';
import { useEntries, Block, BlockUpdatePayload } from '@/hooks/useEntries';
import { BlockEditModal } from '@/components/flow/BlockEditModal';
import { cn } from '@/lib/utils';
import { FilterField, StockEmpty, StockFilterRow, StockHeader, stockRowClass } from './StockLayout';
import { TagFilterDropdown } from './TagFilterDropdown';
import { QuickAddModal } from './QuickAddModal';
import { useTargetBlockHighlight } from '@/hooks/useTargetBlockHighlight';
import { BlockListSkeleton } from '@/components/common/BlockListSkeleton';

interface ScheduleViewProps {
  targetBlockId?: string | null;
  onBlockScrolled?: () => void;
  onSearchCleared?: () => void;
}

// コンテンツから1行目（タイトル）と残り（詳細）を分離
const parseContent = (content: string | null): { title: string; details: string | null } => {
  if (!content) return { title: '', details: null };
  const lines = content.split('\n');
  const title = lines[0] || '';
  const details = lines.length > 1 ? lines.slice(1).join('\n').trim() : null;
  return { title, details };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const;

const startOfDay = (date: Date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const getScheduleStartDate = (block: Block): Date | null => {
  if (!block.starts_at) return null;
  return new Date(block.starts_at);
};

const getScheduleEndDate = (block: Block): Date | null => {
  if (block.ends_at) return new Date(block.ends_at);
  if (block.starts_at) return new Date(block.starts_at);
  return null;
};

const isPastSchedule = (block: Block, now: Date): boolean => {
  const end = getScheduleEndDate(block);
  if (!end) return false;

  // 終日予定は終了日を当日いっぱい有効として扱う
  if (block.is_all_day) {
    return startOfDay(end) < startOfDay(now);
  }

  return end < now;
};

const isScheduleOnToday = (block: Block, today: Date): boolean => {
  const start = getScheduleStartDate(block);
  const end = getScheduleEndDate(block);
  if (!start || !end) return false;

  const todayStart = startOfDay(today);
  const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);

  return start < tomorrowStart && end >= todayStart;
};

const getDaysLabel = (block: Block, today: Date): string | null => {
  const start = getScheduleStartDate(block);
  if (!start) return null;

  const diffDays = Math.round((startOfDay(start).getTime() - startOfDay(today).getTime()) / DAY_MS);
  if (diffDays === 0) return null;
  if (diffDays > 0) return `あと${diffDays}日`;
  return `${Math.abs(diffDays)}日前`;
};

const formatDateWithWeekday = (date: Date) => {
  return `${date.getMonth() + 1}月${date.getDate()}日 (${WEEKDAY_LABELS[date.getDay()]})`;
};

const formatTime = (date: Date) => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const formatScheduleRangeWithWeekday = (
  startsAt: string | null,
  endsAt: string | null,
  isAllDay: boolean,
) => {
  if (!startsAt) return '';

  const start = new Date(startsAt);

  if (isAllDay) {
    if (!endsAt) return formatDateWithWeekday(start);
    const end = new Date(endsAt);
    if (isSameDay(start, end)) return formatDateWithWeekday(start);
    return `${formatDateWithWeekday(start)} ~ ${formatDateWithWeekday(end)}`;
  }

  if (!endsAt) {
    return `${formatDateWithWeekday(start)} ${formatTime(start)}~`;
  }

  const end = new Date(endsAt);
  if (isSameDay(start, end)) {
    return `${formatDateWithWeekday(start)} ${formatTime(start)}~${formatTime(end)}`;
  }

  return `${formatDateWithWeekday(start)} ${formatTime(start)} ~ ${formatDateWithWeekday(end)} ${formatTime(end)}`;
};

export function ScheduleView({ targetBlockId, onBlockScrolled, onSearchCleared }: ScheduleViewProps) {
  const { getBlocksByCategory, updateBlock, deleteBlock } = useEntries();
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [expandedBlocks, setExpandedBlocks] = useState<Set<string>>(new Set());
  const [showAddModal, setShowAddModal] = useState(false);

  const loadBlocks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBlocksByCategory('schedule', { limit: 200 });
      // starts_at でソート（昇順：未来から近い順）
      const sorted = data.sort((a, b) => {
        const aTime = a.starts_at ? new Date(a.starts_at).getTime() : 0;
        const bTime = b.starts_at ? new Date(b.starts_at).getTime() : 0;
        return aTime - bTime;
      });
      setBlocks(sorted);
    } finally {
      setLoading(false);
    }
  }, [getBlocksByCategory]);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

  const handleEditSave = async (updates: BlockUpdatePayload & { images?: string[] }) => {
    if (!editingBlock) return;
    const updated = await updateBlock(editingBlock.id, updates);
    if (updated) {
      setBlocks(prev => prev.map(b => b.id === editingBlock.id ? updated : b));
    }
    setEditingBlock(null);
  };

  const handleDelete = async (blockId: string) => {
    const success = await deleteBlock(blockId);
    if (success) {
      setBlocks(prev => prev.filter(b => b.id !== blockId));
    }
  };

  // フィルタ適用
  const now = new Date();
  const filtered = blocks.filter(block => {
    // タグフィルタ
    if (filterTag && block.tag !== filterTag) return false;
    
    // 過去のスケジュール
    if (!showPast && isPastSchedule(block, now)) {
      return false;
    }
    
    return true;
  });

  // 過去と未来で分ける
  const futureBlocks = filtered.filter(b => {
    return !isPastSchedule(b, now);
  });
  
  const pastBlocks = blocks.filter(b => {
    if (filterTag && b.tag !== filterTag) return false;
    return isPastSchedule(b, now);
  }).sort((a, b) => {
    const aTime = a.starts_at ? new Date(a.starts_at).getTime() : 0;
    const bTime = b.starts_at ? new Date(b.starts_at).getTime() : 0;
    return bTime - aTime;
  });

  useEffect(() => {
    if (!targetBlockId || loading || blocks.length === 0 || showPast) return;

    const targetBlock = blocks.find((block) => block.id === targetBlockId);
    if (targetBlock && isPastSchedule(targetBlock, new Date())) {
      setShowPast(true);
    }
  }, [targetBlockId, loading, blocks, showPast]);

  useTargetBlockHighlight({
    targetBlockId,
    enabled: !loading && blocks.length > 0 && (showPast || futureBlocks.some((block) => block.id === targetBlockId)),
    onTargetHandled: onBlockScrolled,
    onHighlightCleared: onSearchCleared,
  });

  // 展開トグル
  const toggleExpand = (blockId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) {
        next.delete(blockId);
      } else {
        next.add(blockId);
      }
      return next;
    });
  };

  // 予定アイテムのレンダリング
  const renderScheduleItem = (block: Block, isPast = false) => {
    const { title, details } = parseContent(block.content);
    const isExpanded = expandedBlocks.has(block.id);
    const hasDetails = !!details;
    const isTodaySchedule = isScheduleOnToday(block, now);
    const daysLabel = getDaysLabel(block, now);

    return (
      <div
        key={block.id}
        id={`block-${block.id}`}
        className={cn(stockRowClass, 'cursor-pointer transition-colors hover:bg-muted/40', isPast && 'opacity-60')}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1" onClick={() => setEditingBlock(block)}>
            <div className="flex flex-wrap items-baseline gap-x-3 text-[13px] tabular-nums text-muted-foreground">
              <span className={isTodaySchedule ? 'font-bold text-primary' : ''}>
                {formatScheduleRangeWithWeekday(block.starts_at, block.ends_at, block.is_all_day)}
              </span>
              {isTodaySchedule && <span className="font-bold text-primary">今日</span>}
              {daysLabel && <span>{daysLabel}</span>}
            </div>
            {title && (
              <p className="mt-0.5 font-medium text-foreground break-anywhere">{title}</p>
            )}
          </div>
          {hasDetails && (
            <button
              onClick={(e) => toggleExpand(block.id, e)}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? '詳細を閉じる' : '詳細を開く'}
              className="-my-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
        {/* 展開時の詳細 */}
        {hasDetails && isExpanded && (
          <div 
            className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap break-anywhere"
            onClick={() => setEditingBlock(block)}
          >
            {details}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return <BlockListSkeleton rows={5} />;
  }

  return (
    <div>
      <StockHeader
        title="予定"
        summary={`これから ${futureBlocks.length}件`}
        onAdd={() => setShowAddModal(true)}
      />

      <StockFilterRow onClear={filterTag ? () => setFilterTag(null) : undefined}>
        <FilterField label="タグ">
          <TagFilterDropdown value={filterTag} onChange={setFilterTag} className="h-9 rounded-lg px-3" />
        </FilterField>
      </StockFilterRow>

      {/* 未来のスケジュール */}
      {futureBlocks.length === 0 && !showPast ? (
        <StockEmpty title="予定はありません" hint="入力タブから予定を追加できます" />
      ) : (
        <div>
          {futureBlocks.map(block => renderScheduleItem(block))}
        </div>
      )}

      {/* 過去のスケジュール表示トグル */}
      {pastBlocks.length > 0 && (
        <div className="pt-2">
          <button
            onClick={() => setShowPast(!showPast)}
            aria-expanded={showPast}
            className="flex h-11 items-center gap-2 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {showPast ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            過去のスケジュール ({pastBlocks.length})
          </button>
          
          {showPast && (
            <div className="border-t border-border">
              {pastBlocks.map(block => renderScheduleItem(block, true))}
            </div>
          )}
        </div>
      )}

      {/* 編集モーダル */}
      {editingBlock && (
        <BlockEditModal
          block={editingBlock}
          open={!!editingBlock}
          onOpenChange={(open) => !open && setEditingBlock(null)}
          onSave={handleEditSave}
          onDelete={() => {
            handleDelete(editingBlock.id);
            setEditingBlock(null);
          }}
        />
      )}

      {/* 追加モーダル */}
      <QuickAddModal
        open={showAddModal}
        onOpenChange={setShowAddModal}
        category="schedule"
        onBlockAdded={(block) => {
          setBlocks(prev => {
            const updated = [...prev, block];
            return updated.sort((a, b) => {
              const aTime = a.starts_at ? new Date(a.starts_at).getTime() : 0;
              const bTime = b.starts_at ? new Date(b.starts_at).getTime() : 0;
              return aTime - bTime;
            });
          });
        }}
      />
    </div>
  );
}
