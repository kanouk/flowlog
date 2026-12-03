import { CustomTag } from '@/hooks/useCustomTags';
import { TagFilterDropdown } from './TagFilterDropdown';
import { FilterField, SegmentedFilter, StockFilterRow } from './StockLayout';

interface StockFilterPanelProps {
  tagFilter: string;
  onTagChange: (value: string | null) => void;
  customTags: CustomTag[];
  onClear: () => void;
  stateFilter?: {
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
  };
}

/** Flat filter row shared by メモ and あとで; the controls themselves show the active filters. */
export function StockFilterPanel({ tagFilter, onTagChange, customTags, onClear, stateFilter }: StockFilterPanelProps) {
  const hasActiveFilters = tagFilter !== 'all' || (!!stateFilter && stateFilter.value !== 'all');

  return (
    <StockFilterRow onClear={hasActiveFilters ? onClear : undefined}>
      {stateFilter && (
        <FilterField label="状態">
          <SegmentedFilter value={stateFilter.value} onChange={stateFilter.onChange} options={stateFilter.options} />
        </FilterField>
      )}
      <FilterField label="タグ">
        <TagFilterDropdown value={tagFilter === 'all' ? null : tagFilter} onChange={onTagChange} customTags={customTags} className="h-9 rounded-lg px-3" />
      </FilterField>
    </StockFilterRow>
  );
}
