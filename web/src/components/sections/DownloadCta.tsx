import { Link } from 'react-router-dom';
import { Download, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageUploadSlot } from '@/components/common/ImageUploadSlot';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent } from '@/data/site';

export function DownloadCta() {
  const { downloadCta, community } = siteContent;

  return (
    <section id="cong-dong" className="scroll-mt-20 py-14 md:py-20">
      <div id="tai-ung-dung" className="container scroll-mt-20">
        <div className="grid items-center gap-10 rounded-[2rem] border border-border bg-card p-8 shadow-sm sm:p-12 lg:grid-cols-12">
          <Reveal variant="fade-up" className="space-y-5 lg:col-span-7">
            <SectionTag>{community.badge}</SectionTag>
            <h2 className="text-[2rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-foreground sm:text-[2.75rem] lg:text-[3.25rem]">
              {community.title}
            </h2>
            <p className="max-w-xl text-[17px] leading-[1.68] text-muted-foreground sm:text-[19px]">
              {downloadCta.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="group/cta relative inline-flex">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-uth-line animate-pulse-ring group-hover/cta:opacity-0 group-hover/cta:[animation-play-state:paused] motion-reduce:animate-none"
                />
                <Button asChild size="lg" className="relative z-10 h-14 px-8 text-[17px] font-bold">
                  <a href={downloadCta.primaryCta.href}>
                    <Download className="h-5 w-5" aria-hidden="true" />
                    {downloadCta.primaryCta.label}
                  </a>
                </Button>
              </div>

              <Button asChild size="lg" variant="outline" className="h-14 px-8 text-[17px] font-semibold">
                <Link to={downloadCta.secondaryCta.href}>
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                  {downloadCta.secondaryCta.label}
                </Link>
              </Button>
            </div>
          </Reveal>

          <Reveal variant="slide-right" className="lg:col-span-5">
            <div className="animate-float will-change-transform motion-reduce:animate-none">
              <ImageUploadSlot
                label={community.imageLabel}
                variant="card"
                className="aspect-[16/10] text-foreground shadow-md"
              />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
