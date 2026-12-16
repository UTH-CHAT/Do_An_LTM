import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { useReducedMotion } from '@/hooks/useReducedMotion';

function ScrollToHash() {
  const { hash, pathname } = useLocation();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      return;
    }

    const id = hash.slice(1);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  }, [hash, pathname, reducedMotion]);

  return null;
}

export function MainLayout() {
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ScrollToHash />
      <Header />
      <main className="flex-1">
        <div key={pathname} className="animate-page-fade-in motion-reduce:animate-none">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
}
