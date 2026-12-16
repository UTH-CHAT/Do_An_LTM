import { Reveal } from '@/components/common/Reveal';
import { siteContent } from '@/data/site';
import { useCountUp } from '@/hooks/useCountUp';
import { useInView } from '@/hooks/useInView';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

interface StatItemProps {
  value: number;
  label: string;
  suffix?: string;
  delay: number;
  enabled: boolean;
}

function StatItem({ value, label, suffix, delay, enabled }: StatItemProps) {
  const { count, done } = useCountUp(value, { duration: 1800, delay, enabled });
  const reducedMotion = useReducedMotion();
  const formattedFinal = `${value.toLocaleString('vi-VN')}${suffix ?? ''}`;
  const formattedCurrent = `${count.toLocaleString('vi-VN')}${suffix ?? ''}`;

  return (
    <div
      className="rounded-2xl bg-white/80 p-5 shadow-sm backdrop-blur-sm"
      aria-label={`${formattedFinal} ${label.toLowerCase()}`}
    >
      <p
        aria-hidden="true"
        className={cn(
          'inline-block origin-left text-4xl font-bold tracking-tight text-uth-deep tabular-nums sm:text-[2.75rem]',
          done && !reducedMotion && 'animate-stat-pop',
        )}
      >
        {formattedCurrent}
      </p>
      <p className="mt-1.5 text-base font-medium text-uth-deeper/90">{label}</p>
    </div>
  );
}

export function Stats() {
  const { stats } = siteContent;
  const [sectionRef, inView] = useInView<HTMLDivElement>(0.4);

  return (
    <section id="cau-chuyen" className="scroll-mt-20 py-6 md:py-10">
      <div className="container">
        <Reveal variant="scale">
          <div
            ref={sectionRef}
            className="grid items-center gap-8 rounded-[2rem] bg-uth-mint p-7 sm:p-10 lg:grid-cols-12"
          >
            <div className="space-y-3 lg:col-span-5">
              <h2 className="text-3xl font-bold tracking-tight text-uth-deeper sm:text-4xl">
                {stats.title}
              </h2>
              <p className="text-base leading-relaxed text-uth-deeper/85 sm:text-lg">
                {stats.description}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {stats.items.map((item, index) => (
                <StatItem
                  key={item.id}
                  value={item.value}
                  label={item.label}
                  suffix={item.suffix}
                  delay={index * 150}
                  enabled={inView}
                />
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
