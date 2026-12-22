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
      className="rounded-2xl bg-white/85 p-6 shadow-sm backdrop-blur-sm"
      aria-label={`${formattedFinal} ${label.toLowerCase()}`}
    >
      <p
        aria-hidden="true"
        className={cn(
          'inline-block origin-left text-[2.75rem] font-extrabold leading-none tracking-[-0.03em] text-uth-deep tabular-nums sm:text-[3.5rem] lg:text-[4rem]',
          done && !reducedMotion && 'animate-stat-pop',
        )}
      >
        {formattedCurrent}
      </p>
      <p className="mt-2.5 text-[16.5px] font-semibold text-uth-deeper/85 sm:text-[18px]">
        {label}
      </p>
    </div>
  );
}

export function Stats() {
  const { stats } = siteContent;
  const [sectionRef, inView] = useInView<HTMLDivElement>(0.4);

  return (
    <section id="cau-chuyen" className="scroll-mt-20 py-10 md:py-14">
      <div className="container">
        <Reveal variant="scale">
          <div
            ref={sectionRef}
            className="grid items-center gap-10 rounded-[2rem] bg-uth-mint p-8 sm:p-12 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-5">
              <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-uth-deep">
                Quy mô cộng đồng UTH
              </p>
              <h2 className="text-[2rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-uth-deeper sm:text-[2.75rem] lg:text-[3.1rem]">
                {stats.title}
              </h2>
              <p className="text-[17px] leading-[1.68] text-uth-deeper/85 sm:text-[19px]">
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
