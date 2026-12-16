import type { ReactNode } from 'react';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

export type RevealVariant = 'fade-up' | 'slide-left' | 'slide-right' | 'scale';

export interface RevealProps {
  children: ReactNode;
  variant?: RevealVariant;
  delay?: number;
  className?: string;
}

const hiddenClasses: Record<RevealVariant, string> = {
  'fade-up': 'opacity-0 translate-y-6',
  'slide-left': 'opacity-0 -translate-x-10',
  'slide-right': 'opacity-0 translate-x-10',
  scale: 'opacity-0 scale-[0.94]',
};

const visibleClasses: Record<RevealVariant, string> = {
  'fade-up': 'animate-fade-up',
  'slide-left': 'animate-slide-in-left',
  'slide-right': 'animate-slide-in-right',
  scale: 'animate-scale-in',
};

export function Reveal({
  children,
  variant = 'fade-up',
  delay = 0,
  className,
}: RevealProps) {
  const [ref, inView] = useInView<HTMLDivElement>(0.2);
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      style={inView ? { animationDelay: `${delay}ms` } : undefined}
      className={cn(
        inView ? visibleClasses[variant] : hiddenClasses[variant],
        'motion-reduce:animate-none motion-reduce:opacity-100 motion-reduce:transform-none',
        className,
      )}
    >
      {children}
    </div>
  );
}
