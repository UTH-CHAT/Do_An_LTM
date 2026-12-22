import type { AvatarKind } from '../data/mockChat';
import { Icon } from './Icons';

interface AvatarBadgeProps {
  kind: AvatarKind;
  initials?: string;
  size?: 'normal' | 'small' | 'tiny' | 'large';
}

export function AvatarBadge({ kind, initials, size = 'normal' }: AvatarBadgeProps) {
  const sizeClass = size === 'normal' ? '' : size;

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
