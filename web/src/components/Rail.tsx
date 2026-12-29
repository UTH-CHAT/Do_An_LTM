import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { cn } from '@/lib/utils';
import uthChatBrandLogo from '@/assets/uth-chat-brand-logo.svg';
import { AvatarBadge } from './AvatarBadge';
import { Icon, type IconName } from './Icons';

export type NavTab = 'chat' | 'contacts' | 'calls' | 'calendar' | 'files';

const navItems: { id: NavTab; label: string; icon: IconName }[] = [
  { id: 'chat', label: 'Trò chuyện', icon: 'chat' },
  { id: 'contacts', label: 'Danh bạ', icon: 'contacts' },
  { id: 'calls', label: 'Họp nhóm', icon: 'video' },
  { id: 'calendar', label: 'Lịch', icon: 'calendar' },
  { id: 'files', label: 'Tệp', icon: 'file' },
];

interface RailProps {
  activeTab: NavTab;
  chatUnreadCount?: number;
  settingsOpen: boolean;
  userInitials: string;
  userAvatarUrl: string | null;
  onSelectTab: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onToggleAccountMenu: () => void;
}

export function Rail({
  activeTab,
  chatUnreadCount = 0,
  settingsOpen,
  userInitials,
  userAvatarUrl,
  onSelectTab,
  onOpenSettings,
  onToggleAccountMenu,
}: RailProps) {
  const navGroupRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const navBtnRefs = useRef<Record<NavTab, HTMLButtonElement | null>>({
    chat: null,
    contacts: null,
    calls: null,
    calendar: null,
    files: null,
  });
  const stretchTimerRef = useRef<number | null>(null);

  const [pillMetrics, setPillMetrics] = useState<{ y: number; height: number; ready: boolean }>({
    y: 0,
    height: 68,
    ready: false,
  });
  const [pillStretching, setPillStretching] = useState(false);
  const [activeHovered, setActiveHovered] = useState(false);

  const measureActivePill = useCallback(() => {
    const activeEl = navBtnRefs.current[activeTab];
    if (!activeEl) return;
    setPillMetrics({
      y: activeEl.offsetTop,
      height: activeEl.offsetHeight,
      ready: true,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    measureActivePill();
  }, [measureActivePill]);

  useEffect(() => {
    const group = navGroupRef.current;
    if (!group) return;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measureActivePill())
        : null;
    ro?.observe(group);
    window.addEventListener('resize', measureActivePill);
    document.fonts?.ready.then(measureActivePill).catch(() => {});

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureActivePill);
    };
  }, [measureActivePill]);

  useEffect(() => {
    return () => {
      if (stretchTimerRef.current !== null) {
        window.clearTimeout(stretchTimerRef.current);
      }
    };
  }, []);

  function triggerLiquidStretch() {
    setPillStretching(true);
    if (stretchTimerRef.current !== null) {
      window.clearTimeout(stretchTimerRef.current);
    }
    stretchTimerRef.current = window.setTimeout(() => {
      setPillStretching(false);
      stretchTimerRef.current = null;
    }, 280);
  }

  return (
    <nav className="rail" aria-label="Điều hướng chính">
      <div className="brand" aria-label="UTH CHAT" title="UTH CHAT">
        <img
          src={uthChatBrandLogo}
          alt="UTH CHAT"
          className="brand-logo-img"
          draggable={false}
        />
      </div>

      {/* Main Nav Group with Shared Floating Liquid Glass Pill */}
      <div
        ref={navGroupRef}
        className="rail-nav-group"
        onPointerDown={() => setPillStretching(true)}
        onPointerUp={() => setPillStretching(false)}
        onPointerLeave={() => {
          setPillStretching(false);
          setActiveHovered(false);
        }}
      >
        <span
          ref={pillRef}
          aria-hidden="true"
          className={cn(
            'rail-glass-pill',
            pillMetrics.ready && 'is-ready',
            pillStretching && 'is-stretching',
            activeHovered && 'is-hovered',
          )}
          style={
            {
              '--pill-y': `${pillMetrics.y}px`,
              '--pill-h': `${pillMetrics.height}px`,
            } as CSSProperties
          }
        >
          <span className="rail-glass-pill-inner" />
        </span>

        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                navBtnRefs.current[item.id] = node;
              }}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={`nav${isActive ? ' active' : ''}`}
              onClick={() => {
                if (!isActive) {
                  triggerLiquidStretch();
                }
                onSelectTab(item.id);
              }}
              onPointerEnter={() => {
                if (isActive) setActiveHovered(true);
              }}
              onPointerLeave={() => {
                if (isActive) setActiveHovered(false);
              }}
              onPointerMove={(event) => {
                if (!isActive || !pillRef.current) return;
                const rect = event.currentTarget.getBoundingClientRect();
                pillRef.current.style.setProperty(
                  '--pill-mouse-x',
                  `${event.clientX - rect.left}px`,
                );
                pillRef.current.style.setProperty(
                  '--pill-mouse-y',
                  `${event.clientY - rect.top}px`,
                );
              }}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
              {item.id === 'chat' && chatUnreadCount > 0 ? (
                <b
                  className="rail-unread-badge"
                  aria-label={`${chatUnreadCount} tin nhắn chưa đọc`}
                >
                  {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                </b>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="spacer" />

      <button type="button" className="bottomnav" title="Trợ giúp">
        <Icon name="help" />
        <span>Trợ giúp</span>
      </button>

      <button
        type="button"
        data-settings-trigger="true"
        className={`bottomnav bottomnav-settings${settingsOpen ? ' active' : ''}`}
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
