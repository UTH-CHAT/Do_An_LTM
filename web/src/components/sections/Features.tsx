import { Bell, FolderOpen, MessageCircle, Phone } from 'lucide-react';
import { ImageUploadSlot } from '@/components/common/ImageUploadSlot';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent, type FeatureIconName } from '@/data/site';

const featureIcons: Record<FeatureIconName, typeof MessageCircle> = {
  MessageCircle,
  Phone,
  FolderOpen,
  Bell,
};

export function Features() {
  const { features } = siteContent;

  return (
    <section id="tinh-nang" className="scroll-mt-20 py-14 md:py-20">
      <div className="container grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <Reveal variant="slide-left" className="flex justify-center lg:col-span-4">
          <div className="w-full max-w-[270px] animate-float will-change-transform motion-reduce:animate-none">
            <ImageUploadSlot
              label={features.imageLabel}
              variant="phone"
              className="aspect-[4/5] max-w-[270px] text-foreground shadow-lg"
            />
          </div>
        </Reveal>

        <div className="space-y-7 lg:col-span-8">
          <Reveal variant="fade-up" className="space-y-3.5">
            <SectionTag>{features.badge}</SectionTag>
            <h2 className="text-[2rem] font-extrabold leading-[1.1] tracking-[-0.025em] text-foreground sm:text-[2.75rem] lg:text-[3.25rem]">
              {features.title}
            </h2>
          </Reveal>

          <ul className="grid gap-5 pt-1 sm:grid-cols-2">
            {features.items.map((item, index) => {
              const IconComponent = featureIcons[item.icon];
              return (
                <li key={item.id}>
                  <Reveal variant="fade-up" delay={index * 100} className="h-full">
                    <div
                      tabIndex={0}
                      className="group h-full rounded-2xl border border-border bg-card p-6 shadow-sm transition-colors hover:border-uth-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none"
                    >
                      <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-uth-mint-soft text-uth-deep transition-transform duration-300 group-hover:-translate-y-0.5 motion-reduce:transition-none">
                        <IconComponent className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <h3 className="text-[20px] font-bold leading-snug tracking-[-0.015em] text-foreground sm:text-[22px]">
                        <span className="link-underline inline-block">{item.title}</span>
                      </h3>
                      <p className="mt-2 text-[16px] leading-[1.68] text-muted-foreground sm:text-[17px]">
                        {item.description}
                      </p>
                    </div>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
