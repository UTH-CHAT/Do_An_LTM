import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent } from '@/data/site';

export function HowItWorks() {
  const { howItWorks } = siteContent;

  return (
    <section id="cach-hoat-dong" className="scroll-mt-20 py-10 md:py-14">
      <div className="container space-y-8">
        <Reveal variant="fade-up" className="mx-auto max-w-2xl space-y-3 text-center">
          <SectionTag className="text-sm">{howItWorks.badge}</SectionTag>
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {howItWorks.title}
          </h2>
        </Reveal>

        <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:items-center">
          {howItWorks.steps.map((item, index) => (
            <Fragment key={item.step}>
              <Reveal variant="fade-up" delay={index * 100} className="flex-1">
                <article className="h-full rounded-3xl border border-border bg-card p-6 shadow-sm">
                  <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-uth-deep text-lg font-bold text-white">
                    {item.step}
                  </div>
                  <h3 className="text-xl font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-muted-foreground">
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
