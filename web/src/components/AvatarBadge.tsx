import type { AvatarKind } from '../data/mockChat';
import { Icon } from './Icons';

interface AvatarBadgeProps {
  kind: AvatarKind;
  initials?: string;
  size?: 'normal' | 'small' | 'tiny' | 'large';
  avatarUrl?: string;
}

export function AvatarBadge({ kind, initials, size = 'normal', avatarUrl }: AvatarBadgeProps) {
  const sizeClass = size === 'normal' ? '' : size;

  if (avatarUrl) {
    return (
      <span className={`avatar ${sizeClass}`} style={{ overflow: 'hidden', padding: 0 }}>
        <img
          src={avatarUrl}
          alt={initials ?? 'Avatar'}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </span>
    );
  }

  if (kind === 'users') {
    return (
      <span className={`avatar ${sizeClass}`}>
        <Icon name="groups" />
      </span>
    );
  }
  if (kind === 'grad') {
    return (
      <span className={`avatar grad ${sizeClass}`}>
        <Icon name="grad" />
      </span>
    );
  }
  if (kind === 'megaphone') {
    return (
      <span className={`avatar megaphone ${sizeClass}`}>
        <Icon name="megaphone" />
      </span>
    );
  }

  return <span className={`avatar ${kind} ${sizeClass}`}>{initials ?? 'UT'}</span>;
}
