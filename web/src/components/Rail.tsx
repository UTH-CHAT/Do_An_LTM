import { AvatarBadge } from './AvatarBadge';
import { Icon, type IconName } from './Icons';

export type NavTab = 'chat' | 'contacts' | 'groups' | 'calls' | 'calendar' | 'files';

const navItems: { id: NavTab; label: string; icon: IconName }[] = [
  { id: 'chat', label: 'Trò chuyện', icon: 'chat' },
  { id: 'contacts', label: 'Danh bạ', icon: 'contacts' },
  { id: 'groups', label: 'Nhóm', icon: 'groups' },
  { id: 'calls', label: 'Cuộc gọi', icon: 'phone' },
  { id: 'calendar', label: 'Lịch', icon: 'calendar' },
  { id: 'files', label: 'Tệp', icon: 'file' },
];

interface RailProps {
  activeTab: NavTab;
  settingsOpen: boolean;
  userInitials: string;
  userAvatarUrl: string | null;
  onSelectTab: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onToggleAccountMenu: () => void;
}

export function Rail({
  activeTab,
  settingsOpen,
  userInitials,
  userAvatarUrl,
  onSelectTab,
  onOpenSettings,
  onToggleAccountMenu,
}: RailProps) {
  return (
    <nav className="rail" aria-label="Điều hướng chính">
      <div className="brand" aria-label="UTH CHAT">
        <div className="brand-uth">UTH</div>
        <div className="brand-sub">
          <svg
            className="brand-swoosh"
            width="24"
            height="10"
            viewBox="0 0 26 10"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 5.5C8.5 9.2 16.5 8 24 2.5"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
          <span>CHAT</span>
        </div>
      </div>

      {navItems.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`nav${activeTab === item.id ? ' active' : ''}`}
          onClick={() => onSelectTab(item.id)}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </button>
      ))}

      <div className="spacer" />

      <button type="button" className="bottomnav" title="Trợ giúp">
        <Icon name="help" />
        <span>Trợ giúp</span>
      </button>

      <button
        type="button"
        data-settings-trigger="true"
        className={`bottomnav${settingsOpen ? ' active' : ''}`}
        onClick={onOpenSettings}
      >
        <Icon name="settings" />
        <span>Cài đặt</span>
      </button>

      <button
        type="button"
        className="rail-avatar-btn"
        data-avatar-trigger="true"
        aria-label="Tài khoản"
        onClick={onToggleAccountMenu}
      >
        {userAvatarUrl ? (
          <span className="avatar photo">
            <img src={userAvatarUrl} alt="Ảnh đại diện" />
          </span>
        ) : (
          <AvatarBadge kind="person-teal" initials={userInitials} />
        )}
        <span className="rail-online-dot" aria-label="Đang hoạt động" />
      </button>
    </nav>
  );
}
