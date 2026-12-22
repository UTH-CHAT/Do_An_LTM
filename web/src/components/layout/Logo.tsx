import { Link } from 'react-router-dom';
import uthChatBrandLogo from '@/assets/uth-chat-brand-logo.svg';
import { cn } from '@/lib/utils';

export interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <Link
      to="/"
      aria-label="UTH CHAT"
      title="UTH CHAT"
      className={cn(
        'inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
        className,
      )}
    >
      <img
        src={uthChatBrandLogo}
        alt="UTH CHAT"
        draggable={false}
        className="h-11 w-auto object-contain [filter:contrast(1.1)] sm:h-12"
      />
    </Link>
  );
}
