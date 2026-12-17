import { cn } from '@/lib/utils';

interface UthMeetLogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Logo UTH Meet — "Vòng hội tụ đa sắc"
 * 4 cánh hình viên thuốc (capsule) bo tròn xoay chéo đan xen quanh tâm tròn trắng.
 * 4 màu chuẩn: #0B5D42, #10B981, #0D9488, #F97316.
 */
export function UthMeetLogo({
  variant = 'dark',
  size = 'md',
  className,
}: UthMeetLogoProps) {
  const iconSize = size === 'sm' ? 28 : 34;

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Top-left capsule — Xanh rừng #0B5D42 (dark: monochrome charcoal) */}
        <rect
          x="15.5"
          y="3.5"
          width="9"
          height="19"
          rx="4.5"
          transform="rotate(-45 20 20)"
          className="fill-[#0B5D42] dark:fill-[#2d3340]"
        />
        {/* Top-right capsule — Xanh ngọc sáng #10B981 */}
        <rect
          x="15.5"
          y="3.5"
          width="9"
          height="19"
          rx="4.5"
          transform="rotate(45 20 20)"
          className="fill-[#10B981] dark:fill-[#647084]"
        />
        {/* Bottom-right capsule — Xanh cổ vịt #0D9488 */}
        <rect
          x="15.5"
          y="3.5"
          width="9"
          height="19"
          rx="4.5"
          transform="rotate(135 20 20)"
          className="fill-[#0D9488] dark:fill-[#475061]"
        />
        {/* Bottom-left capsule — Cam san hô #F97316 */}
        <rect
          x="15.5"
          y="3.5"
          width="9"
          height="19"
          rx="4.5"
          transform="rotate(225 20 20)"
          className="fill-[#F97316] dark:fill-[#94a3b8]"
        />
        {/* Center convergence dot */}
        <circle cx="20" cy="20" r="5.2" className="fill-white dark:fill-[#121418]" />
      </svg>

      <span
        className={cn(
          'font-meet-heading font-extrabold tracking-[-0.03em] leading-none',
          size === 'sm' ? 'text-[17px]' : 'text-[20px]',
          variant === 'light' ? 'text-white' : 'text-[#0E2A22] dark:text-[#f1f3f7]',
        )}
      >
        UTH Meet
      </span>
    </span>
  );
}
