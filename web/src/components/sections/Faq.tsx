import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Reveal } from '@/components/common/Reveal';
import { SectionTag } from '@/components/common/SectionTag';
import { siteContent } from '@/data/site';

export function Faq() {
  const { faq } = siteContent;

  return (
    <section id="faq" className="scroll-mt-20 py-8 md:py-12">
      <div className="container">
        <div className="rounded-[2rem] bg-uth-deep p-7 text-white sm:p-10 md:p-12">
          <div className="mx-auto max-w-3xl space-y-6">
            <Reveal variant="fade-up" className="space-y-3 text-center">
              <SectionTag className="border-white/25 bg-white/10 text-sm text-uth-mint">
                {faq.badge}
              </SectionTag>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {faq.title}
              </h2>
            </Reveal>

            <Accordion type="single" collapsible className="space-y-3">
              {faq.items.map((item, index) => (
                <Reveal key={item.id} variant="fade-up" delay={index * 100}>
                  <AccordionItem
                    value={item.id}
                    className="border border-white/15 bg-uth-deeper/80 text-white"
                  >
                    <AccordionTrigger className="text-base text-white hover:text-uth-mint sm:text-lg">
                      {item.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-base leading-relaxed text-white/85">
                      {item.answer}
                    </AccordionContent>
                  </AccordionItem>
                </Reveal>
              ))}
            </Accordion>
          </div>
        </div>
      </div>
    </section>
  );
}
