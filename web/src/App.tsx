import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AddMemberModal } from './components/AddMemberModal';
import { ChatPanel } from './components/ChatPanel';
import { ConversationList, type FilterMode } from './components/ConversationList';
import { GroupDetails } from './components/GroupDetails';
import { Icon } from './components/Icons';
import { Rail, type NavTab } from './components/Rail';
import { SettingsModal, type UserProfile } from './components/SettingsModal';
import {
  initialConversations,
  initialMembers,
  initialMessages,
  sharedFiles,
  type ChatMessage,
  type MemberItem,
} from './data/mockChat';

const THEME_KEY = 'uth-chat-dark-mode';

function getCurrentTime(): string {
  return new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function App() {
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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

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

  function handleSendMessage(text: string) {
    const newMsg: ChatMessage = {
      id: `local-${Date.now()}`,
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
    <main className={`app${panelOpen && activeTab === 'chat' ? '' : ' closed'}`}>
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
            onSelect={setSelectedId}
            onSearchChange={setSearch}
            onFilterChange={setFilter}
          />
          <ChatPanel
            conversation={selectedConversation}
            messages={messagesByConv[selectedConversation.id] ?? []}
            panelOpen={panelOpen}
            onTogglePanel={() => setPanelOpen((prev) => !prev)}
            onSendMessage={handleSendMessage}
          />
          {panelOpen && (
            <GroupDetails
              conversation={selectedConversation}
              members={members}
              files={sharedFiles}
              onClose={() => setPanelOpen(false)}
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
          <button
            type="button"
            onClick={() => {
              setAccountMenuOpen(false);
              alert('Chức năng đăng xuất sẽ hoạt động sau khi kết nối Backend.');
            }}
          >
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
