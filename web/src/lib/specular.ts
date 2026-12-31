import type { PointerEvent } from 'react';

/** Cập nhật vị trí vệt sáng cho bề mặt `data-specular` dưới con trỏ. Gắn một lần ở phần tử cha. */
export function trackSpecular(event: PointerEvent<HTMLElement>) {
  const surface = (event.target as Element).closest<HTMLElement>('[data-specular]');
  if (!surface) return;
  // Bề mặt lồng nhau (nút trong modal, trong thẻ) đều được chiếu sáng.
  for (
    let node: HTMLElement | null = surface;
    node;
    node = node.parentElement?.closest<HTMLElement>('[data-specular]') ?? null
  ) {
    const rect = node.getBoundingClientRect();
    node.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    node.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }
}
