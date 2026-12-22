import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface SectionTagProps {
  children: ReactNode;
  className?: string;
}

export function SectionTag({ children, className }: SectionTagProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'px-4 py-1.5 text-[12.5px] font-bold uppercase tracking-[0.1em]',
        className,
      )}
    >
      {children}
    </Badge>
  );
}
