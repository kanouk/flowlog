import { Flag } from 'lucide-react';
import { SelectableControl } from '@/components/ui/selectable-control';
import { PRIORITIES, PRIORITY_CONFIG, TaskPriority } from '@/lib/taskPriority';

interface PrioritySelectorProps {
  value: TaskPriority;
  onChange: (value: TaskPriority) => void;
  disabled?: boolean;
}

export function PrioritySelector({ value, onChange, disabled }: PrioritySelectorProps) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="mr-1 text-sm text-muted-foreground">優先度</span>
      {PRIORITIES.map((priority) => {
        const config = PRIORITY_CONFIG[priority];
        const isSelected = value === priority;

        return (
          <SelectableControl
            key={priority}
            onClick={() => onChange(priority)}
            disabled={disabled}
            appearance="pill"
            size="pill"
            selected={isSelected}
            className="min-h-9 rounded-lg px-3 text-xs"
          >
            {config.label}
          </SelectableControl>
        );
      })}
    </div>
  );
}

// Display component for showing priority in lists
interface PriorityIndicatorProps {
  priority: number;
  className?: string;
}

export function PriorityIndicator({ priority, className = '' }: PriorityIndicatorProps) {
  if (priority === 0) return null;
  
  const config = PRIORITY_CONFIG[priority as TaskPriority] || PRIORITY_CONFIG[0];
  
  return (
    <Flag className={`h-3.5 w-3.5 text-muted-foreground ${className}`} aria-label={`優先度 ${config.label}`} />
  );
}
