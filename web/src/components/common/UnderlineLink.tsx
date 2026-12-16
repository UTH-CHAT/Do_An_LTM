import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export interface UnderlineLinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href: string;
  children: ReactNode;
  className?: string;
}

export function UnderlineLink({
  href,
  children,
  className,
  ...rest
}: UnderlineLinkProps) {
  const isExternal = href.startsWith('http://') || href.startsWith('https://');
  const classes = cn(
    'link-underline inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line rounded-sm',
    className,
  );

  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
        {...rest}
      >
        {children}
      </a>
    );
  }

  return (
    <Link to={href} className={classes} {...rest}>
      {children}
    </Link>
  );
}
