import { Link } from 'react-router-dom';
import { ArrowRight, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageUploadSlot } from '@/components/common/ImageUploadSlot';
import { siteContent } from '@/data/site';

export function Hero() {
  const { hero } = siteContent;

  return (
    <section className="relative overflow-hidden bg-uth-deep pt-12 pb-24 text-white md:pt-20 md:pb-28">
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

      <div className="container relative z-10 grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Cấp 5: Nhãn định vị mở đầu dẫn mắt vào Tiêu đề chính */}
          <p
            className="animate-fade-up motion-reduce:animate-none inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[13px] font-bold uppercase tracking-[0.12em] text-uth-mint"
            style={{ animationDelay: '0ms' }}
          >
            Nền tảng giao tiếp nội bộ · ĐH GTVT TP.HCM
          </p>

          {/* Cấp 1: Display Headline lớn kiểu quảng cáo */}
          <h1
            className="animate-fade-up motion-reduce:animate-none text-[2.6rem] font-extrabold leading-[1.06] tracking-[-0.03em] sm:text-[3.75rem] lg:text-[4.5rem]"
            style={{ animationDelay: '60ms' }}
          >
            {hero.headlineStart}
            <span className="relative inline-block">
              <em className="italic font-extrabold text-uth-mint">
                {hero.headlineEmphasis}
              </em>
              <span
                aria-hidden="true"
                style={{ animationDelay: '600ms' }}
                className="absolute inset-x-0 -bottom-1.5 h-[4px] origin-left rounded-full bg-uth-line animate-draw-line motion-reduce:animate-none"
              />
            </span>
            {hero.headlineEnd}
          </h1>

          {/* Cấp 3: Lead copy bổ trợ rõ nghĩa */}
          <p
            className="animate-fade-up motion-reduce:animate-none max-w-2xl text-[18px] font-normal leading-[1.65] text-white/85 sm:text-[21px]"
            style={{ animationDelay: '140ms' }}
          >
            {hero.description}
          </p>

          <div
            className="animate-fade-up motion-reduce:animate-none flex flex-wrap items-center gap-4 pt-2"
            style={{ animationDelay: '240ms' }}
          >
            <Button
              asChild
              size="lg"
              className="h-14 bg-uth-mint px-8 text-[17px] font-bold text-uth-deeper hover:bg-uth-mint-soft"
            >
              <Link to={hero.primaryCta.href}>
                <Download className="h-5 w-5" aria-hidden="true" />
                {hero.primaryCta.label}
              </Link>
            </Button>

            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-14 border-white/35 px-8 text-[17px] font-semibold text-white hover:bg-white/10 hover:text-white"
            >
              <Link to={hero.secondaryCta.href}>
                {hero.secondaryCta.label}
                <ArrowRight
                  className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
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
