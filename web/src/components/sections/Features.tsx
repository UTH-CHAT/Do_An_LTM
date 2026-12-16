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
    <section id="tinh-nang" className="scroll-mt-20 py-10 md:py-14">
      <div className="container grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <Reveal variant="slide-left" className="flex justify-center lg:col-span-4">
          <div className="w-full max-w-[260px] animate-float will-change-transform motion-reduce:animate-none">
            <ImageUploadSlot
              label={features.imageLabel}
              variant="phone"
              className="aspect-[4/5] max-w-[260px] text-foreground shadow-lg"
            />
          </div>
        </Reveal>

        <div className="space-y-5 lg:col-span-8">
          <Reveal variant="fade-up">
            <SectionTag className="text-sm">{features.badge}</SectionTag>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              {features.title}
            </h2>
          </Reveal>

          <ul className="grid gap-4 pt-1 sm:grid-cols-2">
            {features.items.map((item, index) => {
              const IconComponent = featureIcons[item.icon];
              return (
                <li key={item.id}>
                  <Reveal variant="fade-up" delay={index * 100} className="h-full">
                    <div
                      tabIndex={0}
                      className="group h-full rounded-2xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-uth-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none"
                    >
                      <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-uth-mint-soft text-uth-deep transition-transform duration-300 group-hover:-translate-y-0.5 motion-reduce:transition-none">
                        <IconComponent className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground">
                        <span className="link-underline inline-block">{item.title}</span>
                      </h3>
                      <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">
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
