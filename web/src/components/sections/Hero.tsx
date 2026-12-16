import { Link } from 'react-router-dom';
import { ArrowRight, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageUploadSlot } from '@/components/common/ImageUploadSlot';
import { siteContent } from '@/data/site';

export function Hero() {
  const { hero } = siteContent;

  return (
    <section className="relative overflow-hidden bg-uth-deep pt-10 pb-20 text-white md:pt-14 md:pb-24">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -left-20 top-10 h-64 w-64 rounded-full bg-uth-line/20 blur-3xl animate-float will-change-transform motion-reduce:animate-none"
          style={{ animationDelay: '0s' }}
        />
        <div
          className="absolute right-[12%] top-14 h-48 w-48 rounded-full bg-uth-mint/15 blur-3xl animate-float will-change-transform motion-reduce:animate-none"
          style={{ animationDelay: '-1.8s' }}
        />
        <div
          className="absolute bottom-14 left-[32%] h-56 w-56 rounded-full bg-uth-line/15 blur-3xl animate-float will-change-transform motion-reduce:animate-none"
          style={{ animationDelay: '-3.4s' }}
        />
      </div>

      <div className="container relative z-10 grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-5 lg:col-span-7">
          <h1
            className="animate-fade-up motion-reduce:animate-none text-4xl font-bold leading-[1.14] tracking-tight sm:text-5xl lg:text-[3.5rem]"
            style={{ animationDelay: '0ms' }}
          >
            {hero.headlineStart}
            <span className="relative inline-block">
              <em className="italic font-semibold text-uth-mint">
                {hero.headlineEmphasis}
              </em>
              <span
                aria-hidden="true"
                style={{ animationDelay: '600ms' }}
                className="absolute inset-x-0 -bottom-1 h-[3px] origin-left rounded-full bg-uth-line animate-draw-line motion-reduce:animate-none"
              />
            </span>
            {hero.headlineEnd}
          </h1>

          <p
            className="animate-fade-up motion-reduce:animate-none max-w-xl text-lg leading-relaxed text-white/90 sm:text-xl"
            style={{ animationDelay: '120ms' }}
          >
            {hero.description}
          </p>

          <div
            className="animate-fade-up motion-reduce:animate-none flex flex-wrap items-center gap-4 pt-1"
            style={{ animationDelay: '240ms' }}
          >
            <Button
              asChild
              size="lg"
              className="bg-uth-mint text-base text-uth-deeper hover:bg-uth-mint-soft"
            >
              <Link to={hero.primaryCta.href}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {hero.primaryCta.label}
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/30 text-base text-white hover:bg-white/10 hover:text-white"
            >
              <Link to={hero.secondaryCta.href}>
                {hero.secondaryCta.label}
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          </div>
        </div>

        <div
          className="animate-slide-in-right motion-reduce:animate-none lg:col-span-5"
          style={{ animationDelay: '180ms' }}
        >
          <ImageUploadSlot
            label={hero.imageLabel}
            variant="card"
            className="border-uth-line/80 bg-uth-deeper/70 text-white shadow-2xl"
          />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 leading-none"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="h-10 w-full fill-background sm:h-14"
        >
          <path d="M0,42 C280,86 580,0 920,42 C1160,72 1320,60 1440,32 L1440,80 L0,80 Z" />
        </svg>
      </div>
    </section>
  );
}
