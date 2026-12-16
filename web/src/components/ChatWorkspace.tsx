import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AddMemberModal } from './AddMemberModal';
import { ChatPanel, type ChatScrollPosition } from './ChatPanel';
import { ConversationList, type FilterMode } from './ConversationList';
import { GroupDetails } from './GroupDetails';
import { Icon } from './Icons';
import { Rail, type NavTab } from './Rail';
import { SettingsModal, type UserProfile } from './SettingsModal';
import {
  initialConversations,
  initialMembers,
  initialMessages,
  sharedFiles,
  type ChatMessage,
  type MemberItem,
} from '@/data/mockChat';

const THEME_KEY = 'uth-chat-dark-mode';
const COMPACT_CHAT_QUERY = '(max-width: 900px)';
const EMPTY_MESSAGES: ChatMessage[] = [];

function getCurrentTime(): string {
  return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

interface AppProps {
  onLogout: () => void;
}

export function App({ onLogout }: AppProps) {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [selectedId, setSelectedId] = useState(initialConversations[0].id);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [compactLayout, setCompactLayout] =
    useState(() => window.matchMedia(COMPACT_CHAT_QUERY).matches);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [messagesByConv, setMessagesByConv] =
    useState<Record<string, ChatMessage[]>>(initialMessages);
  const [members, setMembers] = useState<MemberItem[]>(initialMembers);
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: 'Nguyễn Văn A',
    email: 'sv.uth@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
  });
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLElement>(null);
  const scrollPositions = useRef(new Map<string, ChatScrollPosition>());
  const nextMessageId = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const compact = window.matchMedia(COMPACT_CHAT_QUERY);
    const viewport = window.visualViewport;
    const workspace = workspaceRef.current;

    function syncLayout() {
      setCompactLayout(compact.matches);
    }

    function syncHeight() {
      if (viewport?.scale === 1 && viewport.height > 0) {
        workspace?.style.setProperty('--chat-viewport-height', `${viewport.height}px`);
      } else {
        workspace?.style.removeProperty('--chat-viewport-height');
      }
    }

    syncLayout();
    syncHeight();
    compact.addEventListener('change', syncLayout);
    viewport?.addEventListener('resize', syncHeight);
    return () => {
      compact.removeEventListener('change', syncLayout);
      viewport?.removeEventListener('resize', syncHeight);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_KEY, String(darkMode));
    } catch {
      // Ignore storage errors in private mode
    }
  }, [darkMode]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    function handleOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (avatarMenuRef.current?.contains(target)) return;
      if (target?.closest('[data-avatar-trigger="true"]')) return;
      setAccountMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountMenuOpen]);

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialConversations.filter((conv) => {
      if (filter === 'group' && !conv.isGroup) return false;
      if (filter === 'direct' && conv.isGroup) return false;
      if (!q) return true;
      return `${conv.name} ${conv.preview}`.toLowerCase().includes(q);
    });
  }, [search, filter]);

  const selectedConversation =
    initialConversations.find((c) => c.id === selectedId) ?? initialConversations[0];
  const showingConversationList = compactLayout && mobileListOpen;
  const showingDetails = activeTab === 'chat'
    && !showingConversationList
    && (compactLayout ? mobileDetailsOpen : panelOpen);

  function handleSendMessage(text: string) {
    const newMsg: ChatMessage = {
      id: `local-${++nextMessageId.current}`,
      conversationId: selectedConversation.id,
      mine: true,
      time: getCurrentTime(),
      text,
      seen: false,
    };
    setMessagesByConv((prev) => ({
      ...prev,
      [selectedConversation.id]: [...(prev[selectedConversation.id] ?? []), newMsg],
    }));
  }

  function handleAddMember(name: string) {
    setMembers((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        name,
        role: 'Thành viên',
        initials: getInitials(name),
        avatarKind: 'person-blue',
      },
    ]);
  }

  function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUserAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
    setAccountMenuOpen(false);
  }

  return (
    <main
      ref={workspaceRef}
      className={`app${showingDetails ? '' : ' closed'}`}
      data-chat-view={showingConversationList ? 'list' : 'thread'}
    >
      <Rail
        activeTab={activeTab}
        settingsOpen={settingsOpen}
        userInitials={getInitials(userProfile.name)}
        userAvatarUrl={userAvatarUrl}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setAccountMenuOpen(false);
          setSettingsOpen(false);
        }}
        onOpenSettings={() => {
          setAccountMenuOpen(false);
          setSettingsOpen((prev) => !prev);
        }}
        onToggleAccountMenu={() => {
          setSettingsOpen(false);
          setAccountMenuOpen((prev) => !prev);
        }}
      />

      {activeTab === 'chat' ? (
        <>
          <ConversationList
            conversations={visibleConversations}
            selectedId={selectedConversation.id}
            search={search}
            filter={filter}
            onSelect={(id) => {
              setSelectedId(id);
              setMobileListOpen(false);
            }}
            onSearchChange={setSearch}
            onFilterChange={setFilter}
          />
          <ChatPanel
            conversation={selectedConversation}
            messages={messagesByConv[selectedConversation.id] ?? EMPTY_MESSAGES}
            panelOpen={showingDetails}
            onTogglePanel={() => {
              const setOpen = compactLayout ? setMobileDetailsOpen : setPanelOpen;
              setOpen((open) => !open);
            }}
            onSendMessage={handleSendMessage}
            scrollPositions={scrollPositions.current}
            visible={!showingConversationList}
            onShowConversations={compactLayout ? () => {
              setMobileDetailsOpen(false);
              setMobileListOpen(true);
            } : undefined}
          />
          {showingDetails && (
            <GroupDetails
              conversation={selectedConversation}
              members={members}
              files={sharedFiles}
              onClose={() => {
                const setOpen = compactLayout ? setMobileDetailsOpen : setPanelOpen;
                setOpen(false);
              }}
              onOpenAddMember={() => setAddMemberOpen(true)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </>
      ) : (
        <section className="placeholder-panel">
          <div className="placeholder-card">
            <Icon name="settings" size={32} />
            <h2>Mục đang phát triển</h2>
            <p>
              Phân hệ này hiện đang chờ tích hợp theo lộ trình đồ án. Bạn hãy chọn mục{' '}
              <strong>Trò chuyện</strong> ở thanh bên trái để sử dụng giao diện chat chính.
            </p>
          </div>
        </section>
      )}

      {/* Input ẩn dùng để chọn ảnh đại diện */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleAvatarFileChange}
      />

      {/* Popup tài khoản khi bấm Avatar: Cập nhật ảnh đại diện + Đăng xuất (đã bỏ nút Cài đặt) */}
      {accountMenuOpen && (
        <div ref={avatarMenuRef} className="popup" role="menu">
          <div className="popup-user">
            <strong>{userProfile.name}</strong>
            <small>{userProfile.email}</small>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="camera" size={18} />
            Cập nhật ảnh đại diện
          </button>
          {userAvatarUrl && (
            <button
              type="button"
              onClick={() => {
                setUserAvatarUrl(null);
                setAccountMenuOpen(false);
              }}
            >
              <Icon name="close" size={18} />
              Xóa ảnh đại diện
            </button>
          )}
          <button type="button" onClick={onLogout}>
            <Icon name="logout" size={18} />
            Đăng xuất
          </button>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        darkMode={darkMode}
        profile={userProfile}
        onToggleDarkMode={setDarkMode}
        onUpdateProfile={setUserProfile}
        onClose={() => setSettingsOpen(false)}
      />

      <AddMemberModal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        onAdd={handleAddMember}
      />
    </main>
  );
}
