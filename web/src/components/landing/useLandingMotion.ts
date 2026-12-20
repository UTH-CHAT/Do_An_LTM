import { useEffect } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export function useLandingMotion() {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return;
    const root = document.querySelector<HTMLElement>('.uth-landing')!;
    const hero = root.querySelector<HTMLElement>('.hero')!;
    const people = hero.querySelector<HTMLElement>('.people')!;
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1000px)');
    let frame = 0;
    let x = 0;
    let y = 0;

    function paint() {
      frame = 0;
      people.style.translate = x + 'px ' + y + 'px';
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      people.style.removeProperty('translate');
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !pointer.matches) return;
      const bounds = hero.getBoundingClientRect();
      x = (event.clientX / bounds.width - .5) * 14;
      y = ((event.clientY - bounds.top) / bounds.height - .5) * 9;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', reset);
    pointer.addEventListener('change', reset);

    // Only animate once visible. Without IntersectionObserver the content stays visible.
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('entered');
        observer?.unobserve(entry.target);
      }
    }) : null;
    root.querySelectorAll('.features > *, .snapshot').forEach(section => observer?.observe(section));

    return () => {
      observer?.disconnect();
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', reset);
      pointer.removeEventListener('change', reset);
      reset();
    };
  }, [reduced]);
}
