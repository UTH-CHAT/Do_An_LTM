import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent } from '@/data/site';

export function HowItWorks() {
  const { howItWorks } = siteContent;

  return (
    <section id="cach-hoat-dong" className="scroll-mt-20 py-14 md:py-20">
      <div className="container space-y-10">
        <Reveal variant="fade-up" className="mx-auto max-w-3xl space-y-3.5 text-center">
          <SectionTag>{howItWorks.badge}</SectionTag>
          <h2 className="text-[2rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-foreground sm:text-[2.75rem] lg:text-[3.25rem]">
            {howItWorks.title}
          </h2>
        </Reveal>

        <div className="flex flex-col items-stretch gap-5 lg:flex-row lg:items-center">
          {howItWorks.steps.map((item, index) => (
            <Fragment key={item.step}>
              <Reveal variant="fade-up" delay={index * 100} className="flex-1">
                <article className="h-full rounded-3xl border border-border bg-card p-7 shadow-sm">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-uth-deep text-[20px] font-extrabold text-white tabular-nums">
                      {item.step}
                    </span>
                    <span className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-uth-deep">
                      Bước {item.step}
                    </span>
                  </div>
                  <h3 className="text-[21px] font-bold leading-snug tracking-[-0.015em] text-foreground sm:text-[23px]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-[16px] leading-[1.68] text-muted-foreground sm:text-[17px]">
                    {item.description}
                  </p>
                </article>
              </Reveal>

              {index < howItWorks.steps.length - 1 && (
                <Reveal
                  variant="fade-up"
                  delay={index * 100 + 80}
                  className="hidden shrink-0 items-center justify-center lg:flex"
                >
                  <div
                    className="text-uth-deep animate-arrow-nudge motion-reduce:animate-none"
                    aria-hidden="true"
                  >
                    <ArrowRight className="h-6 w-6" />
                  </div>
                </Reveal>
              )}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
