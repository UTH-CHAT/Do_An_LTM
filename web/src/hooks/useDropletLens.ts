import { useEffect, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

const INTERACTIVE = 'button, a, input, select, label, video, audio, [data-no-lens]';

/**
 * Giữ chuột trái trên vùng trống: thấu kính giọt nước bám theo con trỏ, nghiêng nhẹ về phía
 * bề mặt kính gần nhất (`data-specular`), và tạo gợn sóng khi nhấn/thả.
 */
export function useDropletLens(
  rootRef: RefObject<HTMLElement | null>,
  layerRef: RefObject<HTMLElement | null>,
  lensRef: RefObject<HTMLElement | null>,
) {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const root = rootRef.current;
    const layer = layerRef.current;
    const lens = lensRef.current;
    if (!root || !layer || !lens || reducedMotion) return;

    let frame = 0;
    let lastTime = 0;
    let pointerId: number | null = null;
    let x = 0;
    let y = 0;
    let vx = 0;
    let vy = 0;
    let targetX = 0;
    let targetY = 0;

    function toLocal(event: PointerEvent) {
      const rect = root!.getBoundingClientRect();
      return { left: event.clientX - rect.left, top: event.clientY - rect.top, rect };
    }

    function ripple(left: number, top: number) {
      const ring = document.createElement('span');
      ring.className = 'fx-ripple';
      ring.style.left = `${left}px`;
      ring.style.top = `${top}px`;
      ring.addEventListener('animationend', () => ring.remove());
      layer!.append(ring);
    }

    function step(time: number) {
      const dt = Math.min((time - lastTime) / 1000, 1 / 30) / 2;
      lastTime = time;
      for (let i = 0; i < 2; i += 1) {
        vx += ((targetX - x) * 420 - vx * 30) * dt;
        vy += ((targetY - y) * 420 - vy * 30) * dt;
        x += vx * dt;
        y += vy * dt;
      }
      const speed = Math.hypot(vx, vy);
      const stretch = Math.min(speed / 3600, 0.3);
      const angle = Math.atan2(vy, vx);
      lens!.style.transform =
        `translate3d(${x}px, ${y}px, 0) rotate(${angle}rad) scale(${1 + stretch}, ${1 - stretch * 0.6}) rotate(${-angle}rad)`;
      frame = pointerId === null && speed < 4 ? 0 : requestAnimationFrame(step);
    }

    function handleDown(event: PointerEvent) {
      if (event.button !== 0 || event.pointerType === 'touch' || pointerId !== null) return;
      if ((event.target as HTMLElement).closest(INTERACTIVE)) return;
      const { left, top } = toLocal(event);
      pointerId = event.pointerId;
      x = targetX = left;
      y = targetY = top;
      vx = vy = 0;
      root!.classList.add('is-lens-active');
      ripple(left, top);
      if (!frame) {
        lastTime = performance.now();
        frame = requestAnimationFrame(step);
      }
    }

    function handleMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      const { left, top, rect } = toLocal(event);
      targetX = left;
      targetY = top;
      const surface = (event.target as Element | null)?.closest?.('[data-specular]');
      if (surface) {
        const box = surface.getBoundingClientRect();
        targetX += (box.left + box.width / 2 - rect.left - left) * 0.12;
        targetY += (box.top + box.height / 2 - rect.top - top) * 0.12;
      }
    }

    function handleEnd(event: PointerEvent) {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      root!.classList.remove('is-lens-active');
      if (event.type === 'pointerup') {
        const { left, top } = toLocal(event);
        ripple(left, top);
      }
    }

    root.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      cancelAnimationFrame(frame);
      root.classList.remove('is-lens-active');
      layer.querySelectorAll('.fx-ripple').forEach((ring) => ring.remove());
      root.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  }, [layerRef, lensRef, reducedMotion, rootRef]);
}
