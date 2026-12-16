import type { ComponentProps } from 'react';
import { DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export function GroupDialogContent({ className, ...props }: ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent
      className={cn(
        'inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] translate-x-0 translate-y-0 overflow-y-auto p-5 font-sans sm:p-6',
        className,
      )}
      {...props}
    />
  );
}
