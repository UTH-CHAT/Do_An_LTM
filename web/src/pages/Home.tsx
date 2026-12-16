import { useEffect } from 'react';
import { DownloadCta } from '@/components/sections/DownloadCta';
import { Faq } from '@/components/sections/Faq';
import { Features } from '@/components/sections/Features';
import { Hero } from '@/components/sections/Hero';
import { HowItWorks } from '@/components/sections/HowItWorks';
import { Stats } from '@/components/sections/Stats';

export function Home() {
  useEffect(() => {
    document.title = 'UTH CHAT | Kết nối dễ dàng, học tập hiệu quả';
  }, []);

  return (
    <>
      <Hero />
      <Features />
      <Stats />
      <HowItWorks />
      <Faq />
      <DownloadCta />
    </>
  );
}
