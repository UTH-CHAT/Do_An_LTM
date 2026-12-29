/**
 * Design tokens dùng chung cho cả Android và iOS.
 * Sửa token này ảnh hưởng giao diện toàn app — báo Leader bên kia trước khi merge.
 */

export const colors = {
  primary: '#0B5FFF',
  primaryPressed: '#0847C2',
  background: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF2F8',
  border: '#D5DDEA',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textInverse: '#FFFFFF',
  danger: '#DC2626',
  success: '#15803D',
  warning: '#B45309',
  bubbleOwn: '#0B5FFF',
  bubbleOther: '#FFFFFF',
} as const;

/** Màu thanh báo trạng thái kết nối (giữ đúng màu đã hiển thị ở danh sách / chat). */
export const statusColors = {
  warningBackground: '#FEF3C7',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
  warningDot: '#D97706',
  errorBackground: '#FEE2E2',
  errorBorder: '#FECACA',
  errorText: '#991B1B',
  errorDot: '#DC2626',
  actionBackground: '#24615F',
  actionText: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  title: 20,
  heading: 16,
  body: 15,
  caption: 12,
} as const;
