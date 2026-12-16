import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageUploadSlot } from '@/components/common/ImageUploadSlot';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent } from '@/data/site';

export function Community() {
  const { community } = siteContent;

  return (
    <section id="cong-dong" className="scroll-mt-20 py-16 md:py-24">
      <div className="container grid items-center gap-12 lg:grid-cols-12">
        <Reveal variant="slide-left" className="lg:col-span-6">
          <ImageUploadSlot
            label={community.imageLabel}
            variant="card"
            className="text-foreground shadow-md"
          />
        </Reveal>

        <Reveal variant="slide-right" className="space-y-6 lg:col-span-6">
          <SectionTag>{community.badge}</SectionTag>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-4xl">
            {community.title}
          </h2>
          <p className="text-base leading-relaxed text-muted-foreground">
            {community.description}
          </p>
          <div>
            <Button asChild size="lg">
              <Link to={community.cta.href}>
                {community.cta.label}
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
