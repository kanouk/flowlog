import { notifyBlocksChanged } from '@/lib/blockEvents';
import { orderTimeline, type EventTiming, type Period, type TimelinePlacement } from '@/lib/blockTiming';
import { useState, useCallback } from 'react';
import { flowlog, postBlock } from '@/integrations/cloudflare/client';
import { pendingPost, confirmPost } from '@/lib/pendingPost';
import type { Json } from '@/integrations/supabase/types';
import { useAuth } from './useAuth';
import { toast } from 'sonner';
import {
  getTodayKey,
  getDateRangeUTC,
  createOccurredAt,
  parseTimestamp,
  getOccurredAtDayKey,
  isFutureDate,
} from '@/lib/dateUtils';
import type { BlockCategory } from '@/lib/categoryUtils';

export interface UrlMetadata {
  url: string;
  title: string;
  summary: string;
  fetched_at: string;
  source?: string;
  error?: boolean;
  error_message?: string;
}

export interface Block {
  id: string;
  entry_id: string;
  user_id: string;
  content: string | null;
  images: string[];
  occurred_at: string;
  source?: string | null;
  // ユーザーが時刻を確定した日時（回答・手動変更・質問却下でセット。時刻推測の質問対象外になる）
  time_confirmed_at: string | null;
  event_timing?: EventTiming | null;
  timeline_placement?: TimelinePlacement | null;
  content_confirmed_at?: string | null;
  created_at: string;
  category: BlockCategory;
  tag: string | null;
  is_done: boolean;
  done_at: string | null;
  url_metadata: UrlMetadata | null;
  // Schedule fields
  starts_at: string | null;
  ends_at: string | null;
  is_all_day: boolean;
  // Task priority (0=none, 1=low, 2=medium, 3=high)
  priority: number;
  // OCR extracted text
  extracted_text: string | null;
  // Task deadline
  due_at: string | null;
  due_all_day: boolean;
}

export interface Entry {
  id: string;
  user_id: string;
  date: string;
  summary: string | null;
  formatted_content: string | null;
  created_at: string;
  updated_at: string;
  // Score feature
  score: number | null;
  score_details: string | null;
}

export type AddBlockMode = 'toSelectedDate' | 'toNow';

export interface BlockUpdatePayload {
  content?: string;
  occurred_at?: string;
  category?: BlockCategory;
  tag?: string | null;
  is_done?: boolean;
  done_at?: string | null;
  images?: string[];
  // Schedule fields
  starts_at?: string | null;
  ends_at?: string | null;
  is_all_day?: boolean;
  // Task priority
  priority?: number;
  // OCR extracted text
  extracted_text?: string | null;
  // Task deadline
  due_at?: string | null;
  due_all_day?: boolean;
}

export interface GetBlocksByCategoryOptions {
  limit?: number;
  includeCompleted?: boolean; // for tasks
}

// 時刻更新情報
export interface TimeUpdate {
  block_id: string;
  old_time: string;
  new_time: string;
  reason: string;
}

// 時刻質問情報
export interface TimeQuestion {
  block_id: string;
  content_preview: string;
  question: string;
}

// 旧生成レスポンス型（既存の表示・時刻質問との型互換用）
export interface FormatEntryResponse {
  formatted_content: string;
  summary: string;
  time_updates?: TimeUpdate[];
  needs_clarification?: boolean;
  questions?: TimeQuestion[];
  // Score feature
  score?: number;
  score_details?: string;
  score_status?: string;
  score_message?: string;
}

export function useEntries() {
  const { user, session } = useAuth();
  const [loading, setLoading] = useState(false);
  
  // Memoize user.id to prevent unnecessary re-renders from user object changes
  const userId = user?.id;

  /**
   * 空entry削除（クライアント側実装）
   * ※将来的にDBトリガー化を検討（競合対策）
   */
  const cleanupEmptyEntry = useCallback(async (entryId: string) => {
    const { count, error: countError } = await flowlog
      .from('blocks')
      .select('*', { count: 'exact', head: true })
      .eq('entry_id', entryId);
    
    if (countError) {
      console.error('Error counting blocks:', countError);
      return;
    }
    
    if (count === 0) {
      // Preserve the last diary until the server saves the empty-day result and
      // records history. Deleting it here would bypass that preservation path.
      const { data: existing } = await flowlog.from('entries')
        .select('formatted_content').eq('id', entryId).maybeSingle();
      if (existing?.formatted_content) return;
      const { error: deleteError } = await flowlog
        .from('entries')
        .delete()
        .eq('id', entryId);
      
      if (deleteError) {
        console.error('Error deleting empty entry:', deleteError);
      }
    }
  }, []);

  /**
   * dayKey で entry を取得または作成
   */
  const getOrCreateEntryForDate = useCallback(async (dayKey: string) => {
    if (!userId) return null;

    const { data: existing } = await flowlog
      .from('entries')
      .select('*')
      .eq('user_id', userId)
      .eq('date', dayKey)
      .maybeSingle();

    if (existing) return existing as Entry;

    const { data, error } = await flowlog
      .from('entries')
      .insert({ user_id: userId, date: dayKey })
      .select()
      .single();

    if (error) {
      console.error('Error creating entry:', error);
      return null;
    }
    return data as Entry;
  }, [userId]);

  /**
   * 指定日付のブロックを occurred_at 範囲で取得（降順）
   */
  const getBlocksByDate = useCallback(async (selectedDate: string, dayBoundaryHour: number = 0) => {
    if (!userId) return [];
    const { start, end } = getDateRangeUTC(selectedDate, dayBoundaryHour);
    
    const { data, error } = await flowlog
      .from('blocks')
      .select('*')
      .eq('user_id', userId)
      .gte('occurred_at', start)
      .lt('occurred_at', end)
      .order('occurred_at', { ascending: false })
      .order('created_at', { ascending: false });
    
    if (error) {
      console.error('Error fetching blocks:', error);
      return [];
    }
    return orderTimeline(data as unknown as Block[]).blocks;
  }, [userId]);

  /**
   * カテゴリ横断でブロックを取得（Tasks/Read later用）
   * - entry_id依存なし（横断ビュー用）
   * - task: is_done ASC, occurred_at DESC
   * - read_later: occurred_at DESC
   */
  const getBlocksByCategory = useCallback(async (
    category: BlockCategory | BlockCategory[],
    options?: GetBlocksByCategoryOptions
  ): Promise<Block[]> => {
    if (!userId) return [];
    
    const categories = Array.isArray(category) ? category : [category];
    const limit = options?.limit || 100;
    
    let query = flowlog
      .from('blocks')
      .select('*')
      .eq('user_id', userId)
      .in('category', categories);
    
    // タスクの場合のみ、完了済み除外オプション
    if (categories.includes('task') && options?.includeCompleted === false) {
      query = query.eq('is_done', false);
    }
    
    const { data, error } = await query
      .order('occurred_at', { ascending: false })
      .limit(limit);
    
    if (error) {
      console.error('Error fetching blocks by category:', error);
      return [];
    }
    
    let blocks = data as unknown as Block[];
    
    // タスクの場合、クライアント側で並び替え: is_done ASC, then occurred_at DESC (for uncompleted), done_at DESC (for completed)
    if (categories.length === 1 && categories[0] === 'task') {
      blocks = blocks.sort((a, b) => {
        // 未完了を先に
        if (a.is_done !== b.is_done) {
          return a.is_done ? 1 : -1;
        }
        // 同じ状態の場合
        if (a.is_done && b.is_done) {
          // 完了済み: done_at DESC
          const aTime = a.done_at ? parseTimestamp(a.done_at).getTime() : parseTimestamp(a.occurred_at).getTime();
          const bTime = b.done_at ? parseTimestamp(b.done_at).getTime() : parseTimestamp(b.occurred_at).getTime();
          return bTime - aTime;
        }
        // 未完了: occurred_at DESC
        return parseTimestamp(b.occurred_at).getTime() - parseTimestamp(a.occurred_at).getTime();
      });
    }
    
    return blocks;
  }, [userId]);

  /**
   * ブロック追加（過去日対応 + "今で追加"モード + 画像対応 + カテゴリ対応 + タグ対応 + スケジュール対応）
   */
  const addBlockWithDate = useCallback(async ({ 
    content, 
    selectedDate, 
    mode,
    images = [],
    category = 'event',
    tag = null,
    starts_at = null,
    ends_at = null,
    is_all_day = false,
    priority = 0,
    due_at = null,
    due_all_day = false,
    dayBoundaryHour = 0,
    batchKey,
  }: { 
    batchKey?: string;
    content: string; 
    selectedDate: string; 
    mode: AddBlockMode; 
    images?: string[];
    category?: BlockCategory;
    tag?: string | null;
    starts_at?: string | null;
    ends_at?: string | null;
    is_all_day?: boolean;
    priority?: number;
    due_at?: string | null;
    due_all_day?: boolean;
    dayBoundaryHour?: number;
  }) => {
    if (!userId) return { block: null, navigateToDate: null };

    setLoading(true);
    try {
      const {storageKey, post} = await pendingPost({batchKey,userId,content,selectedDate,mode,images,category,tag,starts_at,ends_at,is_all_day,priority,due_at,due_all_day,dayBoundaryHour}, async () => {
      const today = getTodayKey(dayBoundaryHour);
      const isToday = selectedDate === today;
      
      let occurredAt: string;
      
      if (isToday || mode === 'toNow') {
        occurredAt = new Date().toISOString();
      } else {
        // 過去日：その日の最終ブロック + 1分、なければ 23:59 JST
        const { start, end } = getDateRangeUTC(selectedDate, dayBoundaryHour);
        const endMs = parseTimestamp(end).getTime() - 1;
        const { data: lastBlocks } = await flowlog
          .from('blocks')
          .select('occurred_at')
          .eq('user_id', userId)
          .gte('occurred_at', start)
          .lt('occurred_at', end)
          .order('occurred_at', { ascending: false })
          .limit(1);
        
        if (lastBlocks && lastBlocks.length > 0) {
          const lastTime = parseTimestamp(lastBlocks[0].occurred_at);
          const candidateMs = lastTime.getTime() + 60 * 1000;
          occurredAt = new Date(Math.min(candidateMs, endMs)).toISOString();
        } else {
          occurredAt = createOccurredAt(selectedDate, '23:59', dayBoundaryHour);
        }
      }
      
      const dayKey = getOccurredAtDayKey(occurredAt, dayBoundaryHour);
      const entry = await getOrCreateEntryForDate(dayKey);
      if (!entry) throw new Error('Failed to get/create entry');

      const insertData: Record<string, unknown> = {
        entry_id: entry.id,
        user_id: userId,
        content: content || null,
        images,
        occurred_at: occurredAt,
        category,
        tag,
        priority: category === 'task' ? priority : 0,
      };

      // スケジュールカテゴリの場合のみスケジュールフィールドを追加
      if (category === 'schedule') {
        insertData.starts_at = starts_at;
        insertData.ends_at = ends_at;
        insertData.is_all_day = is_all_day;
      }

      // タスクカテゴリの場合のみ期限フィールドを追加
      if (category === 'task' && due_at) {
        insertData.due_at = due_at;
        insertData.due_all_day = due_all_day;
      }

      return insertData;
      });
      const {data,error} = await postBlock(post.values!,post.key);
      if (error) throw error;
      
      const confirm = () => confirmPost(storageKey,post.key);
      if (!batchKey) confirm();
      const today = getTodayKey(dayBoundaryHour);
      const navigateToDate = mode === 'toNow' && selectedDate !== today ? today : null;
      
      notifyBlocksChanged();
      return { block: data as unknown as Block, navigateToDate, confirm };
    } catch (error) {
      console.error('Error adding block:', error);
      toast.error('保存結果を確認できませんでした。同じ内容で再試行できます。');
      return { block: null, navigateToDate: null };
    } finally {
      setLoading(false);
    }
  }, [userId, getOrCreateEntryForDate]);

  /**
   * ブロック更新（汎用：content, occurred_at, category, is_done, done_at）
   */
  const updateBlock = useCallback(async (
    blockId: string, 
    updates: BlockUpdatePayload,
    dayBoundaryHour: number = 0
  ) => {
    if (!userId) return null;

    if (updates.occurred_at && isFutureDate(updates.occurred_at)) {
      toast.error('未来の日時は指定できません');
      return null;
    }

    try {
      const { data: currentBlock } = await flowlog
        .from('blocks')
        .select('entry_id')
        .eq('id', blockId)
        .single();
      
      const oldEntryId = currentBlock?.entry_id;
      
      const updateData: Partial<Pick<Block, 'content' | 'occurred_at' | 'entry_id' | 'category' | 'tag' | 'is_done' | 'done_at' | 'images' | 'starts_at' | 'ends_at' | 'is_all_day' | 'priority' | 'extracted_text' | 'due_at' | 'due_all_day'>> = {};
      
      if (updates.content !== undefined) {
        updateData.content = updates.content;
      }
      if (updates.category !== undefined) {
        updateData.category = updates.category;
      }
      if (updates.tag !== undefined) {
        updateData.tag = updates.tag;
      }
      if (updates.is_done !== undefined) {
        updateData.is_done = updates.is_done;
      }
      if (updates.done_at !== undefined) {
        updateData.done_at = updates.done_at;
      }
      if (updates.images !== undefined) {
        updateData.images = updates.images;
      }
      // Schedule fields
      if (updates.starts_at !== undefined) {
        updateData.starts_at = updates.starts_at;
      }
      if (updates.ends_at !== undefined) {
        updateData.ends_at = updates.ends_at;
      }
      if (updates.is_all_day !== undefined) {
        updateData.is_all_day = updates.is_all_day;
      }
      // Priority field
      if (updates.priority !== undefined) {
        updateData.priority = updates.priority;
      }
      // Extracted text field
      if (updates.extracted_text !== undefined) {
        updateData.extracted_text = updates.extracted_text;
      }
      // Deadline fields
      if (updates.due_at !== undefined) {
        updateData.due_at = updates.due_at;
      }
      if (updates.due_all_day !== undefined) {
        updateData.due_all_day = updates.due_all_day;
      }
      if (updates.occurred_at) {
        const newDayKey = getOccurredAtDayKey(updates.occurred_at, dayBoundaryHour);
        const entry = await getOrCreateEntryForDate(newDayKey);
        if (!entry) throw new Error('Failed to get/create entry');

        updateData.occurred_at = updates.occurred_at;
        updateData.entry_id = entry.id;

      }

      const { data, error } = await flowlog
        .from('blocks')
        .update(updateData)
        .eq('id', blockId)
        .select()
        .single();

      if (error) throw error;
      
      if (oldEntryId && updates.occurred_at) {
        await cleanupEmptyEntry(oldEntryId);
      }
      
      notifyBlocksChanged();
      return data as unknown as Block;
    } catch (error: unknown) {
      console.error('Error updating block:', error);
      const errMsg = error instanceof Error ? error.message : '';
      const errCode = (error as { code?: string })?.code;
      
      // occurred_at の未来日時エラー
      if (errMsg.includes('future') || errMsg.includes('occurred_at')) {
        toast.error('未来の日時は指定できません');
      // タグ制約違反
      } else if (errMsg.includes('blocks_tag_check') || errMsg.includes('tag')) {
        toast.error('タグの保存に失敗しました');
      // その他のCHECK制約違反
      } else if (errCode === '23514') {
        toast.error('入力値が不正です');
      } else {
        toast.error('ブロックの更新に失敗しました');
      }
      return null;
    }
  }, [userId, getOrCreateEntryForDate, cleanupEmptyEntry]);

  const setBlockTiming = useCallback(async (id: string, action: { period: Period } | { dismiss: true } | TimelinePlacement) => {
    const args = 'period' in action ? { p_action: 'period', p_period: action.period }
      : 'dismiss' in action ? { p_action: 'dismiss' }
      : { p_action: 'place', p_later: action.later, p_earlier: action.earlier };
    const { data, error } = await flowlog.rpc('set_block_timing', { p_id: id, ...args });
    if (error) {
      toast.error(error.message || '時刻や順番を保存できませんでした');
      return null;
    }
    return data as unknown as Block;
  }, []);

  /**
   * ブロック更新（後方互換: content + occurred_at）
   */
  const updateBlockWithOccurredAt = useCallback(async (
    blockId: string, 
    content: string, 
    newOccurredAt?: string
  ) => {
    return updateBlock(blockId, { content, occurred_at: newOccurredAt });
  }, [updateBlock]);

  /**
   * ブロック削除（空entry削除対応）
   */
  const deleteBlock = useCallback(async (blockId: string) => {
    const { data: block } = await flowlog
      .from('blocks')
      .select('entry_id')
      .eq('id', blockId)
      .single();
    
    const entryId = block?.entry_id;
    
    const { error } = await flowlog
      .from('blocks')
      .delete()
      .eq('id', blockId);

    if (error) {
      console.error('Error deleting block:', error);
      toast.error('ブロックの削除に失敗しました');
      return false;
    }
    
    if (entryId) {
      await cleanupEmptyEntry(entryId);
    }
    
    notifyBlocksChanged();
    return true;
  }, [cleanupEmptyEntry]);



  /**
   * 全エントリを取得
   */
  const getEntries = useCallback(async () => {
    if (!userId) return [];

    const { data, error } = await flowlog
      .from('entries')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (error) {
      console.error('Error fetching entries:', error);
      return [];
    }
    return data as Entry[];
  }, [userId]);

  /**
   * 特定日付のエントリを取得
   */
  const getEntry = useCallback(async (date: string) => {
    if (!userId) return null;

    const { data, error } = await flowlog
      .from('entries')
      .select('*')
      .eq('user_id', userId)
      .eq('date', date)
      .maybeSingle();

    if (error) {
      console.error('Error fetching entry:', error);
      return null;
    }
    return data as Entry | null;
  }, [userId]);

  /**
   * URLをサマライズ
   */
  const summarizeUrl = useCallback(async (blockId: string, url: string): Promise<UrlMetadata | null> => {
    if (!session) return null;

    try {
      const { data, error } = await flowlog.functions.invoke('summarize-url', {
        body: { url, blockId },
      });

      if (error) throw error;

      if (data?.title && data?.summary) {
        const metadata: UrlMetadata = {
          url,
          title: data.title,
          summary: data.summary,
          fetched_at: new Date().toISOString(),
        };

        // DBに保存
        await flowlog
          .from('blocks')
          .update({ url_metadata: metadata as unknown as Json })
          .eq('id', blockId);

        return metadata;
      }
      return null;
    } catch (error) {
      console.error('Error summarizing URL:', error);
      return null;
    }
  }, [session]);

  return {
    loading,
    cleanupEmptyEntry,
    getOrCreateEntryForDate,
    getBlocksByDate,
    getBlocksByCategory,
    addBlockWithDate,
    updateBlock,
    updateBlockWithOccurredAt,
    setBlockTiming,
    deleteBlock,
    getEntries,
    getEntry,
    summarizeUrl,
  };
}
