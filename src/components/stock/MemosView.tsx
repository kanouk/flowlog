import { useEffect, useState, useCallback, useMemo } from 'react';
import { useEntries, Block, BlockUpdatePayload } from '@/hooks/useEntries';
import { formatTimeWithDayBoundary, formatDisplayDateJST, parseTimestamp } from '@/lib/dateUtils';
import { useDayBoundary } from '@/contexts/DayBoundaryContext';
import { BlockTag } from '@/lib/categoryUtils';
import { useCustomTags } from '@/hooks/useCustomTags';
import { StockFilterPanel } from './StockFilterPanel';
import { StockEmpty, StockHeader, TagText, stockImageGridClass, stockMetaClass, stockRowClass } from './StockLayout';
import { BlockEditModal } from '@/components/flow/BlockEditModal';
import { QuickAddModal } from './QuickAddModal';
import { toast } from 'sonner';
import { useTargetBlockHighlight } from '@/hooks/useTargetBlockHighlight';
import { BlockListSkeleton } from '@/components/common/BlockListSkeleton';

type TagFilter = 'all' | BlockTag | string;

interface MemosViewProps {
  targetBlockId?: string | null;
  onBlockScrolled?: () => void;
  onSearchCleared?: () => void;
}

export function MemosView({ targetBlockId, onBlockScrolled, onSearchCleared }: MemosViewProps) {
  const { dayBoundaryHour } = useDayBoundary();
  const { getBlocksByCategory, updateBlock, deleteBlock } = useEntries();
  const { customTags } = useCustomTags();
  const [memos, setMemos] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const loadMemos = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBlocksByCategory('thought', { limit: 100 });
      setMemos(data);
    } finally {
      setLoading(false);
    }
  }, [getBlocksByCategory]);

  useEffect(() => {
    loadMemos();
  }, [loadMemos]);

  useTargetBlockHighlight({
    targetBlockId,
    enabled: !loading && memos.length > 0,
    onTargetHandled: onBlockScrolled,
    onHighlightCleared: onSearchCleared,
  });

  const filteredMemos = useMemo(() => {
    if (tagFilter === 'all') return memos;
    return memos.filter(m => m.tag === tagFilter);
  }, [memos, tagFilter]);

  const handleTagChange = (value: string | null) => {
    setTagFilter(value || 'all');
  };

  // 編集保存ハンドラー
  const handleEditSave = async (updates: BlockUpdatePayload & { images?: string[] }) => {
    if (!editingBlock) return;
    const updated = await updateBlock(editingBlock.id, updates);
    if (updated) {
      setMemos(prev => {
        const mapped = prev.map(m => m.id === editingBlock.id ? updated : m);
        // 再ソート（occurred_at DESC）
        return mapped.sort((a, b) => 
          parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime()
        );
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
      setMemos(prev => prev.filter(m => m.id !== editingBlock.id));
      toast.success('削除しました');
    }
    setEditingBlock(null);
  };

  if (loading) {
    return <BlockListSkeleton rows={5} />;
  }

  return (
    <div>
      <StockHeader
        title="メモ"
        summary={`${filteredMemos.length}件${tagFilter !== 'all' ? ` / 全${memos.length}件` : ''}`}
        onAdd={() => setShowAddModal(true)}
      />

      <StockFilterPanel
        tagFilter={tagFilter}
        onTagChange={handleTagChange}
        customTags={customTags}
        onClear={() => setTagFilter('all')}
      />

      {/* Memos List */}
      {filteredMemos.length === 0 ? (
        <StockEmpty
          title={tagFilter !== 'all' ? '該当するメモがありません' : 'メモがありません'}
          hint="入力タブでメモを追加すると、ここに表示されます"
        />
      ) : (
        <div>
          {filteredMemos.map((memo) => {
            const hasContent = memo.content && memo.content.trim().length > 0;
            const hasImages = memo.images && memo.images.length > 0;
            
            return (
              <div 
                key={memo.id} 
                id={`block-${memo.id}`}
                className={`${stockRowClass} cursor-pointer transition-colors hover:bg-muted/40`}
                onClick={() => setEditingBlock(memo)}
              >
                {hasContent && (
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap break-anywhere">
                    {memo.content}
                  </p>
                )}
                
                {hasImages && (
                  <div className={stockImageGridClass(memo.images!.length, !!hasContent)}>
                    {memo.images!.map((url, i) => (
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
                  <TagText tag={memo.tag} customTags={customTags} />
                  <span className="tabular-nums">
                    {formatDisplayDateJST(memo.occurred_at, dayBoundaryHour)} {formatTimeWithDayBoundary(memo.occurred_at, dayBoundaryHour)}
                  </span>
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
        category="thought"
        onBlockAdded={(block) => {
          setMemos(prev => {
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
