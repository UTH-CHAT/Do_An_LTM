import type { SVGProps } from 'react';

const paths = {
  chat: (
    <>
      <path d="M21 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4Z" />
      <path d="M9 9h7M9 13h5" />
    </>
  ),
  contacts: (
    <>
      <circle cx="10" cy="7" r="4" />
      <path d="M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2zm15-7h4m-2-2v4" />
    </>
  ),
  groups: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m12-14a3 3 0 0 1 0 6m4 8v-2a4 4 0 0 0-3-4" />
      <circle cx="10" cy="8" r="3" />
    </>
  ),
  phone: <path d="M7 3 4 4c-3 3 3 13 9 16 4 2 7 1 8-2l-5-4-3 2a14 14 0 0 1-6-6l2-3z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 10h18" />
    </>
  ),
  file: <path d="M6 3h8l5 5v13H6zM14 3v6h5" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9a3 3 0 1 1 4 3c-1 0-1 1-1 2m0 3h.01" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m10 2 4 0 1 3 3 1 3 3-1 3 1 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 1-3-1-3 3-3 3-1z" />
    </>
  ),
  edit: <path d="M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M9 15l1-5L19 1l4 4-9 9z" />,
  search: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="m15 15 6 6" />
    </>
  ),
  pin: <path d="m8 3 8 0-1 6 4 4H5l4-4zM12 13v8" />,
  grad: <path d="m2 9 10-5 10 5-10 5zM6 11v6q6 4 12 0v-6" />,
  megaphone: <path d="m3 9 16-5v16L3 15zM6 16l2 5" />,
  video: (
    <>
      <rect x="2" y="5" width="14" height="14" rx="2" />
      <path d="m16 9 6-4v14l-6-4" />
    </>
  ),
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M14 4v16" />
      <path d="M15 5h5v14h-5z" fill="currentColor" stroke="none" />
    </>
  ),
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />,
  picture: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8" cy="8" r="2" />
      <path d="m3 18 6-6 4 4 3-3 5 5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  smile: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 14q4 5 8 0M8 9h.01M16 9h.01" />
    </>
  ),
  clip: <path d="m8 15 7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l10-10" />,
  send: <path d="m3 3 19 9-19 9 4-9zM7 12h15" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
    </>
  ),
  moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z" />,
  checkDouble: (
    <>
      <path d="m2 12.5 4 4 8-8" />
      <path d="m9 15.5 2 2 9-9" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18M10 6.2c.6-.1 1.3-.2 2-.2 6.4 0 10 6 10 6a15 15 0 0 1-2.2 2.7M6.2 7.8A16.2 16.2 0 0 0 2 12s3.6 6 10 6c1.6 0 3-.4 4.2-.9" />
      <path d="M9.5 12a2.5 2.5 0 0 0 2.5 2.5" />
    </>
  ),
  arrowUpRight: <path d="M6 18 18 6M8 6h10v10" />,
  check: <path d="m4.5 12 5 5 10-10" pathLength={1} />,
  shield: <path d="M12 3 19 6v6c0 4.8-3.2 8.2-7 9.5C8.2 20.2 5 16.8 5 12V6l7-3Z" />,
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
      <circle cx="12" cy="14" r="3.5" />
    </>
  ),
  arrowLeft: <path d="M19 12H5m6-6-6 6 6 6" />,
  logout: <path d="M10 4H4v16h6m4-13 5 5-5 5m-6-5h13" />,
} as const;

export type IconName = keyof typeof paths;

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 22, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
