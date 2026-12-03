import { useEffect, useState, useCallback, useMemo } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { useEntries, Block, BlockUpdatePayload } from '@/hooks/useEntries';
import { TaskCheckbox } from '@/components/ui/task-checkbox';
import { formatTimeWithDayBoundary, formatDisplayDateJST, parseTimestamp } from '@/lib/dateUtils';
import { useDayBoundary } from '@/contexts/DayBoundaryContext';
import { BlockTag } from '@/lib/categoryUtils';
import { FilterField, SegmentedFilter, StockEmpty, StockFilterRow, StockHeader, TagText, stockImageGridClass, stockMetaClass, stockRowClass } from './StockLayout';
import { useCustomTags } from '@/hooks/useCustomTags';
import { TagFilterDropdown } from './TagFilterDropdown';
import { PriorityFilterDropdown } from './PriorityFilterDropdown';
import { BlockEditModal } from '@/components/flow/BlockEditModal';
import { QuickAddModal } from './QuickAddModal';
import { PRIORITY_CONFIG, TaskPriority } from '@/lib/taskPriority';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useTargetBlockHighlight } from '@/hooks/useTargetBlockHighlight';
import { BlockListSkeleton } from '@/components/common/BlockListSkeleton';

type TaskFilter = 'all' | 'incomplete';
type TagFilter = 'all' | BlockTag | string;
type PriorityFilter = 'all' | TaskPriority;

interface TasksViewProps {
  targetBlockId?: string | null;
  onBlockScrolled?: () => void;
  onSearchCleared?: () => void;
}

export function TasksView({ targetBlockId, onBlockScrolled, onSearchCleared }: TasksViewProps) {
  const { dayBoundaryHour } = useDayBoundary();
  const { getBlocksByCategory, updateBlock, deleteBlock } = useEntries();
  const { customTags } = useCustomTags();
  
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBlocksByCategory('task', { limit: 200 });
      setBlocks(data);
    } finally {
      setLoading(false);
    }
  }, [getBlocksByCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useTargetBlockHighlight({
    targetBlockId,
    enabled: !loading && blocks.length > 0,
    onTargetHandled: onBlockScrolled,
    onHighlightCleared: onSearchCleared,
  });

  const filteredBlocks = useMemo(() => {
    let result = blocks;
    if (filter === 'incomplete') {
      result = result.filter(b => !b.is_done);
    }
    if (tagFilter !== 'all') {
      result = result.filter(b => b.tag === tagFilter);
    }
    if (priorityFilter !== 'all') {
      result = result.filter(b => (b.priority || 0) === priorityFilter);
    }
    return result;
  }, [blocks, filter, priorityFilter, tagFilter]);

  const handleTaskToggle = async (block: Block) => {
    const newIsDone = !block.is_done;
    const updates: BlockUpdatePayload = {
      is_done: newIsDone,
      done_at: newIsDone ? new Date().toISOString() : null,
    };
    
    // Optimistic update
    setBlocks(prev => {
      const updated = prev.map(b => 
        b.id === block.id ? { ...b, ...updates } : b
      );
      // Re-sort: incomplete first (sorted by priority then occurred_at), completed by done_at
      return updated.sort((a, b) => {
        if (a.is_done !== b.is_done) return a.is_done ? 1 : -1;
        if (a.is_done && b.is_done) {
          const aTime = a.done_at ? parseTimestamp(a.done_at).getTime() : parseTimestamp(a.occurred_at).getTime();
          const bTime = b.done_at ? parseTimestamp(b.done_at).getTime() : parseTimestamp(b.occurred_at).getTime();
          return bTime - aTime;
        }
        // Incomplete: sort by priority DESC, then occurred_at DESC
        const priorityDiff = (b.priority || 0) - (a.priority || 0);
        if (priorityDiff !== 0) return priorityDiff;
        return parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime();
      });
    });
    
    const result = await updateBlock(block.id, updates);
    if (!result) {
      // Rollback on failure
      loadData();
      toast.error('更新に失敗しました');
    } else {
      toast.success(newIsDone ? '完了にしました' : '未完了に戻しました');
    }
  };

  const handleTagChange = (value: string | null) => {
    setTagFilter(value || 'all');
  };

  const hasActiveFilters = filter !== 'all' || tagFilter !== 'all' || priorityFilter !== 'all';

  // 編集保存ハンドラー
  const handleEditSave = async (updates: BlockUpdatePayload & { images?: string[] }) => {
    if (!editingBlock) return;
    const updated = await updateBlock(editingBlock.id, updates);
    if (updated) {
    setBlocks(prev => {
      const mapped = prev.map(b => b.id === editingBlock.id ? updated : b);
      // 再ソート (priority対応)
      return mapped.sort((a, b) => {
        if (a.is_done !== b.is_done) return a.is_done ? 1 : -1;
        if (a.is_done && b.is_done) {
          const aTime = a.done_at ? parseTimestamp(a.done_at).getTime() : parseTimestamp(a.occurred_at).getTime();
          const bTime = b.done_at ? parseTimestamp(b.done_at).getTime() : parseTimestamp(b.occurred_at).getTime();
          return bTime - aTime;
        }
        // Incomplete: sort by priority DESC, then occurred_at DESC
        const priorityDiff = (b.priority || 0) - (a.priority || 0);
        if (priorityDiff !== 0) return priorityDiff;
        return parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime();
      });
    });
      toast.success('更新しました');
    }
    setEditingBlock(null);
  };

  // 削除ハンドラー
  const handleEditDelete = async () => {
    if (!editingBlock) return;
    const success = await deleteBlock(editingBlock.id);
    if (success) {
      setBlocks(prev => prev.filter(b => b.id !== editingBlock.id));
      toast.success('削除しました');
    }
    setEditingBlock(null);
  };

  const { incompleteCount, completedCount } = useMemo(() => {
    return blocks.reduce(
      (counts, block) => {
        if (block.is_done) counts.completedCount += 1;
        else counts.incompleteCount += 1;
        return counts;
      },
      { incompleteCount: 0, completedCount: 0 },
    );
  }, [blocks]);

  if (loading) {
    return <BlockListSkeleton rows={5} />;
  }

  return (
    <div>
      <StockHeader
        title="タスク"
        summary={`未完了 ${incompleteCount}件 / 完了 ${completedCount}件`}
        onAdd={() => setShowAddModal(true)}
      />

      <StockFilterRow
        onClear={hasActiveFilters ? () => {
          setFilter('all');
          setTagFilter('all');
          setPriorityFilter('all');
        } : undefined}
      >
        <FilterField label="状態">
          <SegmentedFilter
            value={filter}
            onChange={setFilter}
            options={[{ value: 'all', label: 'すべて' }, { value: 'incomplete', label: '未完了' }]}
          />
        </FilterField>
        <FilterField label="タグ">
          <TagFilterDropdown
            value={tagFilter === 'all' ? null : tagFilter}
            onChange={handleTagChange}
            customTags={customTags}
            className="h-9 rounded-lg px-3"
          />
        </FilterField>
        <FilterField label="優先">
          <PriorityFilterDropdown value={priorityFilter} onChange={setPriorityFilter} />
        </FilterField>
      </StockFilterRow>

      {/* Task List */}
      {filteredBlocks.length === 0 ? (
        <StockEmpty
          title={hasActiveFilters ? '該当するタスクはありません' : 'タスクがありません'}
          hint="入力タブでタスクを追加すると、ここに表示されます"
        />
      ) : (
        <div>
          {filteredBlocks.map((block) => {
            const hasContent = block.content && block.content.trim().length > 0;
            const hasImages = block.images && block.images.length > 0;
            const priority = (block.priority || 0) as TaskPriority;
            
            return (
              <div 
                key={block.id} 
                id={`block-${block.id}`}
                className={cn(stockRowClass, 'cursor-pointer transition-colors hover:bg-muted/40', block.is_done && 'opacity-60')}
                onClick={() => setEditingBlock(block)}
              >
                <div className="flex items-start gap-2.5">
                  {/* Checkbox */}
                  <div className="mt-0.5 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
                    <TaskCheckbox
                      checked={block.is_done}
                      onToggle={() => handleTaskToggle(block)}
                    />
                  </div>
                  
                  <div className="min-w-0 flex-1">
                    {hasContent && (
                      <p className={`text-foreground leading-relaxed whitespace-pre-wrap break-anywhere ${
                        block.is_done ? 'line-through text-muted-foreground' : ''
                      }`}>
                        {block.content}
                      </p>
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
                      {priority > 0 && (
                        <span className="font-bold text-foreground">優先度 {PRIORITY_CONFIG[priority]?.label}</span>
                      )}
                      {/* Deadline display */}
                      {block.due_at && (() => {
                        const isOverdue = !block.is_done && new Date(block.due_at) < new Date();
                        const dueDate = new Date(block.due_at);
                        const dueMonth = dueDate.getMonth() + 1;
                        const dueDay = dueDate.getDate();
                        const dueLabel = block.due_all_day 
                          ? `${dueMonth}/${dueDay} 終日`
                          : `${dueMonth}/${dueDay} ${String(dueDate.getHours()).padStart(2,'0')}:${String(dueDate.getMinutes()).padStart(2,'0')}`;
                        return (
                          <span className={cn(
                            "inline-flex items-center gap-1 tabular-nums",
                            isOverdue && "font-bold text-destructive"
                          )}>
                            {isOverdue ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                            期限 {dueLabel}
                            {isOverdue && '（期限切れ）'}
                          </span>
                        );
                      })()}
                      <TagText tag={block.tag} customTags={customTags} />
                      <span className="tabular-nums">
                        {formatDisplayDateJST(block.occurred_at, dayBoundaryHour)} {formatTimeWithDayBoundary(block.occurred_at, dayBoundaryHour)}
                      </span>
                      {block.is_done && block.done_at && (
                        <span className="tabular-nums">
                          完了 {formatDisplayDateJST(block.done_at, dayBoundaryHour)} {formatTimeWithDayBoundary(block.done_at, dayBoundaryHour)}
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

      {/* 編集モーダル */}
      {editingBlock && (
        <BlockEditModal
          block={editingBlock}
          open={!!editingBlock}
          onOpenChange={(open) => !open && setEditingBlock(null)}
          onSave={handleEditSave}
          onDelete={handleEditDelete}
        />
      )}

      {/* 追加モーダル */}
      <QuickAddModal
        open={showAddModal}
        onOpenChange={setShowAddModal}
        category="task"
        onBlockAdded={(block) => {
          setBlocks(prev => {
            const updated = [block, ...prev];
            return updated.sort((a, b) => {
              if (a.is_done !== b.is_done) return a.is_done ? 1 : -1;
              // Incomplete: sort by priority DESC, then occurred_at DESC
              const priorityDiff = (b.priority || 0) - (a.priority || 0);
              if (priorityDiff !== 0) return priorityDiff;
              return parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime();
            });
          });
        }}
      />
    </div>
  );
}
