import { useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from './useReducedMotion';

interface SpringPillOptions {
  /** Khung chứa các mục có thuộc tính `data-pill-key`. */
  containerRef: RefObject<HTMLElement | null>;
  pillRef: RefObject<HTMLElement | null>;
  axis: 'x' | 'y';
  activeKey: string;
  onSelect: (key: string) => void;
}

const DRAG_THRESHOLD_PX = 4;
const SETTLE_SPRING = { stiffness: 340, damping: 27 };
const DRAG_SPRING = { stiffness: 1100, damping: 58 };

/**
 * Viên thuốc trượt theo mục đang chọn bằng lò xo và kéo được bằng chuột trái.
 * Mỗi khung hình chỉ ghi `transform`; độ co giãn tỉ lệ với vận tốc.
 */
export function useSpringPill({ containerRef, pillRef, axis, activeKey, onSelect }: SpringPillOptions) {
  const reducedMotion = useReducedMotion();
  const latest = useRef({ activeKey, onSelect });
  const retargetRef = useRef<(animate: boolean) => void>(() => {});

  useEffect(() => {
    latest.current = { activeKey, onSelect };
  });

  useEffect(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    let frame = 0;
    let lastTime = 0;
    let ready = false;
    let position = 0;
    let velocity = 0;
    let target = 0;
    let size = 1;
    let sizeVelocity = 0;
    let targetSize = 1;
    let press: { pointerId: number; start: number; grab: number; dragging: boolean } | null = null;
    let suppressClick = false;
    let suppressTimer = 0;

    const items = () => Array.from(container.querySelectorAll<HTMLElement>('[data-pill-key]'));
    const startOf = (item: HTMLElement) => (axis === 'x' ? item.offsetLeft : item.offsetTop);
    const sizeOf = (item: HTMLElement) => (axis === 'x' ? item.offsetWidth : item.offsetHeight);
    const activeItem = () => items().find((item) => item.dataset.pillKey === latest.current.activeKey);

    function pointerPosition(event: PointerEvent) {
      const rect = container!.getBoundingClientRect();
      return axis === 'x'
        ? event.clientX - rect.left + container!.scrollLeft
        : event.clientY - rect.top + container!.scrollTop;
    }

    function render() {
      const stretch = reducedMotion ? 0 : Math.min(Math.abs(velocity) / 4200, 0.26);
      const along = (size / targetSize) * (1 + stretch);
      const across = 1 - stretch * 0.55 - (press?.dragging && !reducedMotion ? 0.03 : 0);
      // Tâm co giãn nằm giữa pill, nên bù phần chênh giữa kích thước thật và kích thước đích.
      const offset = position + (size - targetSize) / 2;
      pill!.style.transform = axis === 'x'
        ? `translate3d(${offset}px, 0, 0) scale(${along}, ${across})`
        : `translate3d(0, ${offset}px, 0) scale(${across}, ${along})`;
    }

    function step(time: number) {
      const elapsed = Math.min((time - lastTime) / 1000, 1 / 30);
      lastTime = time;
      const spring = press?.dragging ? DRAG_SPRING : SETTLE_SPRING;
      const dt = elapsed / 4;
      for (let i = 0; i < 4; i += 1) {
        velocity += ((target - position) * spring.stiffness - velocity * spring.damping) * dt;
        position += velocity * dt;
        sizeVelocity += ((targetSize - size) * spring.stiffness - sizeVelocity * spring.damping) * dt;
        size += sizeVelocity * dt;
      }
      const settled = Math.abs(target - position) < 0.1 && Math.abs(velocity) < 4
        && Math.abs(targetSize - size) < 0.1 && Math.abs(sizeVelocity) < 4;
      if (settled) {
        position = target;
        size = targetSize;
        velocity = 0;
        sizeVelocity = 0;
        frame = 0;
      } else {
        frame = requestAnimationFrame(step);
      }
      render();
    }

    function wake() {
      if (reducedMotion) {
        position = target;
        size = targetSize;
        velocity = 0;
        render();
        return;
      }
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    }

    function retarget(animate: boolean) {
      const item = activeItem();
      if (!item || press?.dragging) return;
      target = startOf(item);
      targetSize = Math.max(1, sizeOf(item));
      pill!.style[axis === 'x' ? 'width' : 'height'] = `${targetSize}px`;
      if (!ready || !animate) {
        ready = true;
        position = target;
        size = targetSize;
        velocity = 0;
        sizeVelocity = 0;
        // Dùng style vì React ghi đè className mỗi lần render.
        pill!.style.opacity = '1';
        render();
        return;
      }
      render();
      wake();
    }
    retargetRef.current = retarget;

    function handleDown(event: PointerEvent) {
      if (event.button !== 0 || event.pointerType === 'touch') return;
      const item = (event.target as HTMLElement).closest<HTMLElement>('[data-pill-key]');
      if (!item || item.dataset.pillKey !== latest.current.activeKey) return;
      const at = pointerPosition(event);
      press = { pointerId: event.pointerId, start: at, grab: at - position, dragging: false };
    }

    function handleMove(event: PointerEvent) {
      if (!press || event.pointerId !== press.pointerId) return;
      const at = pointerPosition(event);
      if (!press.dragging) {
        if (Math.abs(at - press.start) < DRAG_THRESHOLD_PX) return;
        press.dragging = true;
        container!.setPointerCapture(event.pointerId);
        container!.classList.add('is-dragging-pill');
      }
      const list = items();
      const min = startOf(list[0]);
      const last = list[list.length - 1];
      const max = startOf(last) + sizeOf(last) - targetSize;
      target = Math.min(max, Math.max(min, at - press.grab));
      wake();
    }

    function handleEnd(event: PointerEvent) {
      if (!press || event.pointerId !== press.pointerId) return;
      const wasDragging = press.dragging;
      press = null;
      if (!wasDragging) return;
      container!.classList.remove('is-dragging-pill');

      if (event.type === 'pointerup') {
        // Trình duyệt vẫn phát `click` sau khi kéo; bỏ qua đúng một lần đó.
        suppressClick = true;
        window.clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(() => {
          suppressClick = false;
        }, 0);
        const center = target + targetSize / 2;
        const nearest = items().reduce((best, item) =>
          Math.abs(startOf(item) + sizeOf(item) / 2 - center)
            < Math.abs(startOf(best) + sizeOf(best) / 2 - center) ? item : best);
        const key = nearest.dataset.pillKey;
        if (key && key !== latest.current.activeKey) latest.current.onSelect(key);
      }
      // Nếu lựa chọn mới bị từ chối, viên thuốc quay về mục hiện tại;
      // nếu được chấp nhận, effect theo `activeKey` sẽ đổi đích ngay sau đó.
      retarget(true);
    }

    function handleClick(event: MouseEvent) {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }

    retarget(false);
    const observer = new ResizeObserver(() => {
      const item = activeItem();
      // Chỉ nhảy khi bố cục thật sự đổi, không cắt ngang chuyển động đang chạy.
      if (item && (startOf(item) !== target || sizeOf(item) !== targetSize)) retarget(false);
    });
    observer.observe(container);
    items().forEach((item) => observer.observe(item));

    container.addEventListener('pointerdown', handleDown);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    container.addEventListener('click', handleClick, true);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(suppressTimer);
      observer.disconnect();
      container.classList.remove('is-dragging-pill');
      container.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
      container.removeEventListener('click', handleClick, true);
    };
  }, [axis, containerRef, pillRef, reducedMotion]);

  useEffect(() => {
    retargetRef.current(true);
  }, [activeKey]);
}
