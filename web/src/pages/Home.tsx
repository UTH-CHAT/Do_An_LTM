import { useEffect, useState } from 'react';
import { Header } from '@/components/landing/Header';
import { useLandingMotion } from '@/components/landing/useLandingMotion';
import { Hero } from '@/components/landing/Hero';
import { Features, Clubs, Search, Faq } from '@/components/landing/Sections';
import { Footer } from '@/components/landing/Footer';
import { Notify } from '@/components/landing/notify';
import '@/components/landing/typography.css';
import '@/components/landing/landing.css';
import '@/components/landing/motion.css';

export function Home() {
  useLandingMotion();
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    document.title = 'UTH CHAT | Chung trường. Chung sóng.';
    if (window.scrollY === 0 && window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return <Notify.Provider value={setNotice}>
    <div className="uth-landing">
      <Header />
      <main>
        <Hero />
        <Features />
        <Clubs />
        <Search />
        <Faq />
        <div className="campus" id="campus"><img loading="lazy" src="/landing/campus.webp" alt="Sinh viên trước tòa nhà Trường Đại học Giao thông vận tải TP. Hồ Chí Minh" /></div>
      </main>
      <Footer />
      <div role="status" className="notice">{notice}</div>
    </div>
  </Notify.Provider>;
}
