import { showsPostedTime, timingLabel, type Period } from '@/lib/blockTiming';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TimeQuestion } from './TimeQuestion';
import { useState } from 'react';
import { Trash2, Pencil, FileInput, GripVertical, ScanText, Loader2, ChevronDown, ChevronUp, Copy, RefreshCw, MoreHorizontal } from 'lucide-react';
import { Block, BlockUpdatePayload } from '@/hooks/useEntries';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { PhotoDialogContent } from '@/components/common/PhotoDialogContent';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { TaskCheckbox } from '@/components/ui/task-checkbox';
import { formatTimeJST, formatTimeWithDayBoundary } from '@/lib/dateUtils';
import { BlockCategory, BlockTag, CATEGORY_CONFIG, TAG_CONFIG, TAGS, formatScheduleRange } from '@/lib/categoryUtils';
import { useCustomTags } from '@/hooks/useCustomTags';
import { PRIORITY_CONFIG, type TaskPriority } from '@/lib/taskPriority';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { BlockEditModal } from './BlockEditModal';
import { flowlog } from '@/integrations/cloudflare/client';
import { toast } from 'sonner';
interface BlockListProps {
  blocks: Block[];
  onDelete?: (blockId: string) => void;
  onUpdate?: (blockId: string, updates: BlockUpdatePayload) => void;
  onTimingAnswer?: (id: string, answer: { period: Period } | { dismiss: true }) => Promise<boolean>;
  onExactTime?: (id: string, time: string) => Promise<boolean>;
  onDragEnd?: (activeId: string, overId: string) => void;
  showDelete?: boolean;
  editable?: boolean;
  selectedDate?: string;
  highlightQuery?: string | null;
  dayBoundaryHour?: number;
}

// テキスト内のキーワードをハイライト
function highlightText(text: string, query: string | null | undefined): React.ReactNode {
  if (!query?.trim()) return text;
  
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  const parts = text.split(regex);
  
  return parts.map((part, i) => 
    i % 2 === 1 ? (
      <mark key={i} className="bg-yellow-300 dark:bg-yellow-500/50 text-foreground rounded px-0.5">
        {part}
      </mark>
    ) : part
  );
}

// カテゴリ表示（選択ボタンと同じ、カテゴリ色のアイコン＋ラベル）
function CategoryBadge({ category }: { category: BlockCategory }) {
  const config = CATEGORY_CONFIG[category];
  const Icon = config.icon;

  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className={`h-3.5 w-3.5 ${config.color}`} aria-hidden="true" />
      {config.label}
    </span>
  );
}

// Check if value is a base tag
function isBaseTag(value: string | null): value is BlockTag {
  return value !== null && TAGS.includes(value as BlockTag);
}

// タグ表示（表示専用）- カスタムタグ対応
function TagBadge({ tag, customTags }: { tag: string | null; customTags: ReturnType<typeof useCustomTags>['customTags'] }) {
  if (!tag) return null;
  const label = isBaseTag(tag) ? TAG_CONFIG[tag].label : customTags.find(t => t.id === tag)?.name;
  return label ? <span>#{label}</span> : null;
}

// ソート可能なブロックアイテム（並び替えハンドルは行の時刻列に常時表示する）
function SortableBlockItem({ 
  block, 
  children, 
  editable 
}: { 
  block: Block; 
  children: (dragHandle: React.ReactNode) => React.ReactNode; 
  editable: boolean;
}) {
  const isTemporary = block.id.startsWith('temp-');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ 
    id: block.id,
    disabled: !editable || isTemporary,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const dragHandle = editable && !isTemporary ? (
    <button
      {...attributes}
      {...listeners}
      type="button"
      aria-label="並び替え"
      className="-ml-1.5 flex h-7 w-7 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/60 transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <GripVertical className="h-4 w-4" />
    </button>
  ) : null;

  return (
    <div ref={setNodeRef} style={style} className="bg-background">
      {children(dragHandle)}
    </div>
  );
}

export function BlockList({ 
  blocks, 
  onDelete, 
  onUpdate,
  onDragEnd,
  showDelete = true,
  editable = true,
  selectedDate,
  highlightQuery,
  dayBoundaryHour = 0,
  onTimingAnswer,
  onExactTime,
}: BlockListProps) {
  const [timingBlock, setTimingBlock] = useState<string | null>(null);
  const hasTimeAnchors = blocks.filter(b => b.event_timing?.kind === 'exact' || b.event_timing?.kind === 'period').length >= 2;
  const [modalImage, setModalImage] = useState<string | null>(null);
  const [editingBlock, setEditingBlock] = useState<Block | null>(null);
  const [blockToDelete, setBlockToDelete] = useState<string | null>(null);
  const [extractingBlockId, setExtractingBlockId] = useState<string | null>(null);
  const [expandedExtractedText, setExpandedExtractedText] = useState<Set<string>>(new Set());
  const { customTags } = useCustomTags();

  const sensors = useSensors(
    useSensor(PointerSensor, { 
      activationConstraint: { distance: 8 } 
    })
  );

  const handleDragEndInternal = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onDragEnd?.(active.id as string, over.id as string);
  };

  const handleTaskToggle = (block: Block) => {
    if (!onUpdate || block.category !== 'task') return;
    
    const newIsDone = !block.is_done;
    onUpdate(block.id, { 
      is_done: newIsDone,
      done_at: newIsDone ? new Date().toISOString() : null,
    });
  };

  const handleEditSave = async (updates: BlockUpdatePayload & { images?: string[] }) => {
    if (!editingBlock || !onUpdate) return;
    onUpdate(editingBlock.id, updates);
  };

  const handleExtractText = async (block: Block) => {
    if (!block.images || block.images.length === 0) return;
    setExtractingBlockId(block.id);
    try {
      const { data: { session } } = await flowlog.auth.getSession();
      if (!session) {
        toast.error('ログインが必要です');
        return;
      }
      const response = await flowlog.functions.invoke('ocr-image', {
        body: { block_id: block.id, image_urls: block.images },
      });
      if (response.error) {
        throw new Error(response.error.message || 'テキスト抽出に失敗しました');
      }
      const extracted = response.data?.extracted_text;
      if (extracted && onUpdate) {
        // Update local block state via onUpdate
        onUpdate(block.id, { extracted_text: extracted } as BlockUpdatePayload);
      }
      toast.success('テキストを抽出しました');
      setExpandedExtractedText(prev => new Set(prev).add(block.id));
    } catch (error) {
      console.error('OCR error:', error);
      toast.error('テキスト抽出に失敗しました');
    } finally {
      setExtractingBlockId(null);
    }
  };

  const toggleExtractedText = (blockId: string) => {
    setExpandedExtractedText(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  };

  const handleEditDelete = () => {
    if (!editingBlock || !onDelete) return;
    onDelete(editingBlock.id);
    setEditingBlock(null);
  };

  const openEditModal = (block: Block) => {
    if (!editable || block.id.startsWith('temp-')) return;
    setEditingBlock(block);
  };

  if (blocks.length === 0) {
    return (
      <div className="border-b border-border py-12 text-center">
        <p className="text-muted-foreground">
          まだ何も書かれていません
        </p>
        <p className="text-sm text-muted-foreground mt-1">
          上の入力欄に、思い浮かんだことを書いてみましょう
        </p>
      </div>
    );
  }

  return (
    <>
      <DndContext 
        sensors={sensors} 
        collisionDetection={closestCenter}
        onDragEnd={handleDragEndInternal}
      >
        <SortableContext items={blocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
          <div>
            {blocks.map((block) => {
              const isTemporary = block.id.startsWith('temp-');
              const hasImages = block.images && block.images.length > 0;
              const hasContent = block.content && block.content.trim().length > 0;
              const isTask = block.category === 'task';
              const isSchedule = block.category === 'schedule';
              const timeText = timingLabel(block, at => formatTimeWithDayBoundary(at, dayBoundaryHour), true);
              const canAskTiming = !!(onTimingAnswer && onExactTime && !isTemporary && block.event_timing);
              const timeInferred = canAskTiming && block.event_timing!.origin === 'inferred' && !block.timeline_placement;
              const timeAskable = canAskTiming && !timeInferred && block.event_timing!.kind === 'unknown'
                && !block.event_timing!.dismissed && !block.timeline_placement && hasTimeAnchors && !showsPostedTime(block);
              const priority = (block.priority || 0) as TaskPriority;
              const timeClass = 'whitespace-nowrap text-[13px] leading-6 text-muted-foreground tabular-nums';

              return (
                <SortableBlockItem key={block.id} block={block} editable={editable}>
                  {(dragHandle) => (
                  <div
                    id={`block-${block.id}`}
                    className={`border-b border-border py-3.5 ${isTemporary ? 'opacity-60' : ''}`}
                  >
                    <div className="grid grid-cols-[5.25rem_minmax(0,1fr)_auto] items-start">
                      {/* 時刻（左の軸）と並び替えハンドル。いちばん長い「時刻未確認」でも本文との間が空くよう、右に余白を取る */}
                      <div className="flex flex-col items-start pr-3">
                        {canAskTiming ? (
                          <Popover open={timingBlock === block.id} onOpenChange={open => setTimingBlock(open ? block.id : null)}>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                className={`${timeClass} rounded-sm text-left underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                aria-label="出来事の時刻を確認"
                              >
                                {timeText}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[min(23rem,calc(100vw-2rem))] p-1" align="start">
                              <TimeQuestion
                                blockId={block.id}
                                contentPreview={block.event_timing!.kind !== 'unknown' && block.event_timing!.evidence
                                  ? `手がかり：${block.event_timing!.evidence}` : block.content || '写真の記録'}
                                question="いつごろですか？"
                                onAnswer={async (id, period) => { if (await onTimingAnswer!(id, { period })) setTimingBlock(null); }}
                                onAnswerExactTime={async (id, time) => { if (await onExactTime!(id, time)) setTimingBlock(null); }}
                                onDismiss={async id => { if (await onTimingAnswer!(id, { dismiss: true })) setTimingBlock(null); }}
                                onClose={() => setTimingBlock(null)}
                                canDismiss={block.event_timing!.origin !== 'human'}
                                suggestedTime={block.event_timing!.kind === 'exact' ? formatTimeJST(block.event_timing!.at)
                                  : showsPostedTime(block) ? formatTimeJST(block.occurred_at) : undefined}
                              />
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <span className={timeClass}>{timeText}</span>
                        )}
                        {dragHandle}
                      </div>

                      <div className="flex min-w-0 items-start gap-2.5">
                      {/* タスクチェックボックス */}
                      {isTask && (
                        <div className="mt-0.5 flex-shrink-0">
                          <TaskCheckbox
                            checked={block.is_done}
                            onToggle={() => handleTaskToggle(block)}
                            disabled={isTemporary}
                          />
                        </div>
                      )}
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-2">
                          <div className="flex-1">
                          {hasContent && (
                              <p 
                                className={`text-foreground leading-relaxed whitespace-pre-wrap break-words break-anywhere ${
                                  block.is_done ? 'line-through text-muted-foreground' : ''
                                }`}
                              >
                                {highlightText(block.content!, highlightQuery)}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* 画像表示 */}
                        {hasImages && (
                          <div className={`grid gap-2 ${hasContent ? 'mt-3' : ''} ${block.images!.length === 1 ? 'grid-cols-1 max-w-[10rem]' : block.images!.length === 2 ? 'grid-cols-2 max-w-xs' : 'grid-cols-3 max-w-sm'}`}>
                            {block.images!.map((url, i) => (
                              <img
                                key={i}
                                src={url}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-full aspect-square object-cover rounded-md cursor-pointer hover:opacity-80 transition-opacity border border-border"
                                onClick={() => setModalImage(url)}
                              />
                            ))}
                          </div>
                        )}
                        
                        {/* OCR テキスト抽出 */}
                        {hasImages && (
                          <div className="mt-2 space-y-1.5">
                            {block.extracted_text ? (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => toggleExtractedText(block.id)}
                                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                                  >
                                    <ScanText className="h-3 w-3" />
                                    <span>抽出テキスト</span>
                                    {expandedExtractedText.has(block.id) ? (
                                      <ChevronUp className="h-3 w-3" />
                                    ) : (
                                      <ChevronDown className="h-3 w-3" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (!onUpdate) return;
                                      onUpdate(block.id, { extracted_text: null } as BlockUpdatePayload);
                                      toast.success('抽出テキストを削除しました');
                                    }}
                                    className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                                    title="抽出テキストを削除"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={() => handleExtractText(block)}
                                    disabled={extractingBlockId === block.id}
                                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                                    title="再抽出"
                                  >
                                    <RefreshCw className={`h-3 w-3 ${extractingBlockId === block.id ? 'animate-spin' : ''}`} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (!onUpdate || !block.extracted_text) return;
                                      const newContent = block.content
                                        ? block.content + '\n\n' + block.extracted_text
                                        : block.extracted_text;
                                      onUpdate(block.id, { content: newContent });
                                      toast.success('本文に追加しました');
                                    }}
                                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                                    title="本文に追加"
                                  >
                                    <FileInput className="h-3 w-3" />
                                  </button>
                                </div>
                                {expandedExtractedText.has(block.id) && (
                                  <div className="text-xs bg-muted/50 rounded-md p-2.5 whitespace-pre-wrap text-muted-foreground border border-border/50">
                                    {block.extracted_text}
                                  </div>
                                )}
                              </>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1.5 px-2"
                                onClick={() => handleExtractText(block)}
                                disabled={extractingBlockId === block.id}
                              >
                                {extractingBlockId === block.id ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    抽出中...
                                  </>
                                ) : (
                                  <>
                                    <ScanText className="h-3 w-3" />
                                    テキスト抽出
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        )}
                        
                        {/* カテゴリ・予定の時間・タグ・優先度 */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <CategoryBadge category={block.category} />
                          {isSchedule && block.starts_at && (
                            <span className="tabular-nums">{formatScheduleRange(block.starts_at, block.ends_at, block.is_all_day)}</span>
                          )}
                          <TagBadge tag={block.tag} customTags={customTags} />
                          {isTask && priority > 0 && (
                            <span className="font-bold text-foreground">優先度 {PRIORITY_CONFIG[priority]?.label}</span>
                          )}
                          {timeInferred && <span>時刻は本文から</span>}
                          {timeAskable && (
                            <button
                              type="button"
                              onClick={() => setTimingBlock(block.id)}
                              className="rounded-sm font-bold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              いつごろ？
                            </button>
                          )}
                        </div>
                      </div>
                      </div>

                      {/* 操作（常時表示。スマホは「…」にまとめる） */}
                      {!isTemporary && (
                        <div className="-mr-2 -mt-2 flex items-center">
                          {editable && onUpdate && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
                              aria-label="編集"
                              onClick={() => openEditModal(block)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-11 w-11 text-muted-foreground hover:text-foreground sm:h-10 sm:w-10"
                                aria-label="このログの操作"
                              >
                                <MoreHorizontal className="h-5 w-5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {hasContent && (
                                <DropdownMenuItem
                                  onSelect={() => {
                                    navigator.clipboard.writeText(block.content!);
                                    toast.success('コピーしました');
                                  }}
                                >
                                  <Copy className="mr-2 h-4 w-4" />
                                  本文をコピー
                                </DropdownMenuItem>
                              )}
                              {editable && onUpdate && (
                                <DropdownMenuItem onSelect={() => openEditModal(block)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  編集
                                </DropdownMenuItem>
                              )}
                              {showDelete && onDelete && (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() => setBlockToDelete(block.id)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  削除
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                </SortableBlockItem>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      {/* 画像拡大モーダル */}
      <Dialog open={!!modalImage} onOpenChange={() => setModalImage(null)}>
        <PhotoDialogContent>
          {modalImage && (
            <img
              src={modalImage}
              alt=""
              decoding="async"
              className="w-full h-auto max-h-[80vh] object-contain rounded"
            />
          )}
        </PhotoDialogContent>
      </Dialog>

      {/* 編集モーダル */}
      {editingBlock && (
        <BlockEditModal
          block={editingBlock}
          open={!!editingBlock}
          onOpenChange={(open) => !open && setEditingBlock(null)}
          onSave={handleEditSave}
          onDelete={showDelete ? handleEditDelete : undefined}
          selectedDate={selectedDate}
        />
      )}

      {/* 削除確認ダイアログ */}
      <AlertDialog open={!!blockToDelete} onOpenChange={(open) => !open && setBlockToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>このログを削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>
              この操作は取り消せません。ログとそれに紐づく画像が完全に削除されます。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (blockToDelete && onDelete) {
                  onDelete(blockToDelete);
                }
                setBlockToDelete(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              削除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
