// Public destinations only. Leave unset until a release or support channel is available.
export const landingLinks = {
  android: import.meta.env.VITE_ANDROID_URL,
  ios: import.meta.env.VITE_IOS_URL,
  groups: import.meta.env.VITE_GROUPS_URL,
  basketball: import.meta.env.VITE_BASKETBALL_URL,
  music: import.meta.env.VITE_MUSIC_URL,
  photography: import.meta.env.VITE_PHOTOGRAPHY_URL,
  support: import.meta.env.VITE_SUPPORT_URL,
  feedback: import.meta.env.VITE_FEEDBACK_URL,
  report: import.meta.env.VITE_REPORT_URL,
  privacy: import.meta.env.VITE_PRIVACY_URL,
  terms: import.meta.env.VITE_TERMS_URL,
} as const;
