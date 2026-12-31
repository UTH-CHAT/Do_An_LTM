const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatDate = (iso: string) => date.format(new Date(iso));

export const formatDateTime = (iso: string) => `${time.format(new Date(iso))}, ${formatDate(iso)}`;

export function formatRelative(iso: string): string {
  const saved = new Date(iso);
  const dayStart = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((dayStart(new Date()) - dayStart(saved)) / 86_400_000);
  if (days === 0) return `Hôm nay, ${time.format(saved)}`;
  if (days === 1) return `Hôm qua, ${time.format(saved)}`;
  return date.format(saved);
}
