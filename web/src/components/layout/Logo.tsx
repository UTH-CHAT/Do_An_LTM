import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <Link
      to="/"
      className={cn(
        'inline-flex items-center gap-2.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line rounded-lg',
        className,
      )}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
        <MessageSquare className="h-5 w-5 text-uth-line" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold tracking-tight">UTH CHAT</span>
    </Link>
  );
}
