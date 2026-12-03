import { ChevronDown, Tag } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { BlockTag, TAGS, TAG_CONFIG } from '@/lib/categoryUtils';
import type { CustomTag } from '@/hooks/useCustomTags';
import { cn } from '@/lib/utils';
import { getIconComponent } from '@/lib/iconUtils';

interface TagFilterDropdownProps {
  value: string | null; // 'all' | BlockTag | customTagId
  onChange: (value: string | null) => void;
  customTags?: CustomTag[];
  className?: string;
}

function isBaseTag(value: string | null): value is BlockTag {
  return value !== null && TAGS.includes(value as BlockTag);
}

export function TagFilterDropdown({ 
  value, 
  onChange, 
  customTags = [],
  className 
}: TagFilterDropdownProps) {
  // Determine current display
  const getCurrentDisplay = () => {
    if (!value || value === 'all') {
      return {
        icon: Tag,
        label: '全タグ',
      };
    }
    
    if (isBaseTag(value)) {
      const config = TAG_CONFIG[value];
      return {
        icon: config.icon,
        label: config.label,
      };
    }
    
    // Custom tag
    const customTag = customTags.find(t => t.id === value);
    if (customTag) {
      return {
        icon: getIconComponent(customTag.icon),
        label: customTag.name,
      };
    }
    
    return {
      icon: Tag,
      label: '全タグ',
    };
  };

  const display = getCurrentDisplay();
  const DisplayIcon = display.icon;
  const hasCustomTags = customTags.length > 0;
  const isFiltering = value && value !== 'all';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`タグ: ${display.label}`}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            isFiltering
              ? "border-primary bg-primary/5 font-bold text-primary"
              : "border-border bg-background text-foreground hover:bg-muted",
            className
          )}
        >
          <DisplayIcon className="h-4 w-4" />
          <span className="hidden sm:inline">{display.label}</span>
          <ChevronDown className="h-3 w-3 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        {/* All tags option */}
        <DropdownMenuItem
          onClick={() => onChange(null)}
          className={cn(!value || value === 'all' ? 'bg-muted' : '')}
        >
          <Tag className="h-4 w-4 mr-2 text-muted-foreground" />
          全タグ
        </DropdownMenuItem>
        
        <DropdownMenuSeparator />
        
        {/* Base tags */}
        {TAGS.map((t) => {
          const config = TAG_CONFIG[t];
          const Icon = config.icon;
          return (
            <DropdownMenuItem
              key={t}
              onClick={() => onChange(t)}
              className={cn(value === t ? 'bg-muted' : '')}
            >
              <Icon className="h-4 w-4 mr-2 text-muted-foreground" />
              {config.label}
            </DropdownMenuItem>
          );
        })}
        
        {/* Custom tags submenu */}
        {hasCustomTags && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Tag className="h-4 w-4 mr-2 text-muted-foreground" />
                その他
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                {customTags.map((tag) => {
                  const IconComponent = getIconComponent(tag.icon);
                  return (
                    <DropdownMenuItem
                      key={tag.id}
                      onClick={() => onChange(tag.id)}
                      className={cn(value === tag.id ? 'bg-muted' : '')}
                    >
                      <IconComponent className="h-4 w-4 mr-2 text-muted-foreground" />
                      {tag.name}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
