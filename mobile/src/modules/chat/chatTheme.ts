import type { ImageSourcePropType } from 'react-native';

/**
 * Bảng màu cục bộ cho module Chat (W2-IOS-03), đồng bộ tone Teal / Mint của `dev/web`
 * và component `Avatar` / `MessageBubble` dùng chung từ `W2-IOS-02` (#24615F, #D4E7E4, #EBF3F2).
 */
export const chatPalette = {
  primary: '#24615F',
  primaryDeep: '#1A4B49',
  primaryDisabled: '#B8D0CD',
  canvas: '#F3F8F7',
  surface: '#FFFFFF',
  surfaceTint: '#EBF3F2',
  avatarSoft: '#D4E7E4',
  border: '#DCE9E7',
  borderStrong: '#C5DCD9',
  ink: '#1C2A2B',
  inkSecondary: '#5B6E70',
  inkMuted: '#829395',
  groupBg: '#E3F2EF',
  groupBorder: '#BCD9D4',
  groupText: '#1E5654',
  directBg: '#F0F5F4',
  directBorder: '#D6E4E2',
  directText: '#4B6364',
  online: '#22C55E',
  textInverse: '#FFFFFF',
} as const;

export const UTH_ROBOT_LOGO: ImageSourcePropType = require('./assets/uth-robot-logo.png');
