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
    <section id="faq" className="scroll-mt-20 py-10 md:py-16">
      <div className="container">
        <div className="rounded-[2rem] bg-uth-deep p-8 text-white sm:p-12 md:p-14">
          <div className="mx-auto max-w-3xl space-y-8">
            <Reveal variant="fade-up" className="space-y-3.5 text-center">
              <SectionTag className="border-white/25 bg-white/10 text-uth-mint">
                {faq.badge}
              </SectionTag>
              <h2 className="text-[2rem] font-extrabold leading-[1.1] tracking-[-0.025em] sm:text-[2.75rem] lg:text-[3.25rem]">
                {faq.title}
              </h2>
            </Reveal>

            <Accordion type="single" collapsible className="space-y-3.5">
              {faq.items.map((item, index) => (
                <Reveal key={item.id} variant="fade-up" delay={index * 100}>
                  <AccordionItem
                    value={item.id}
                    className="border border-white/15 bg-uth-deeper/80 text-white"
                  >
                    <AccordionTrigger className="text-[18px] font-bold leading-snug text-white hover:text-uth-mint sm:text-[20px]">
                      {item.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-[16px] leading-[1.7] text-white/85 sm:text-[17px]">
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
