import { useEffect, useState } from 'react';
import { useReducedMotion } from './useReducedMotion';

export interface UseCountUpOptions {
  duration?: number;
  delay?: number;
  enabled: boolean;
}

export interface UseCountUpResult {
  count: number;
  done: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function useCountUp(
  target: number,
  { duration = 1800, delay = 0, enabled }: UseCountUpOptions,
): UseCountUpResult {
  const reducedMotion = useReducedMotion();
  const [count, setCount] = useState<number>(() => (reducedMotion ? target : 0));
  const [done, setDone] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setCount(target);
      setDone(true);
      return;
    }
    if (!enabled) return;

    let frameId = 0;
    let startTime: number | null = null;
    const timeoutId = window.setTimeout(() => {
      const tick = (now: number) => {
        if (startTime === null) {
          startTime = now;
        }
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = easeOutCubic(progress);
        setCount(Math.round(target * eased));

        if (progress < 1) {
          frameId = window.requestAnimationFrame(tick);
        } else {
          setCount(target);
          setDone(true);
        }
      };

      frameId = window.requestAnimationFrame(tick);
    }, delay);

    return () => {
      window.clearTimeout(timeoutId);
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [target, duration, delay, enabled, reducedMotion]);

  return { count, done };
}
