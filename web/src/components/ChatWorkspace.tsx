import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AddMemberModal,
  type GroupInfoUpdate,
  type GroupManageTab,
} from './AddMemberModal';
import { ChatPanel, type ChatScrollPosition } from './ChatPanel';
import { ConversationList, type FilterMode } from './ConversationList';
import { GroupDetails } from './GroupDetails';
import { Icon } from './Icons';
import { Rail, type NavTab } from './Rail';
import { SettingsModal, type UserProfile } from './SettingsModal';
import {
  CreateGroupDialog,
  type CreateGroupPayload,
} from './chat/CreateGroupDialog';
import { NewDirectChatDialog } from './chat/NewDirectChatDialog';
import { GroupInviteDialog } from './chat/GroupInviteDialog';
import {
  createGroupMessage,
  createLocalId,
  findCurrentGroupOwner,
  memberFromDirectory,
} from '@/data/groupMembership';
import {
  CURRENT_USER_ID,
  directoryUsers,
  initialConversations,
  initialFilesByConv,
  initialMembersByConv,
  initialMessages,
  type ChatMessage,
  type ConversationItem,
  type DirectoryUser,
  type GroupMembershipEvent,
  type MemberItem,
  type SharedFileItem,
} from '@/data/mockChat';

const THEME_KEY = 'uth-chat-dark-mode';
const WORKSPACE_STORAGE_KEY = 'uth-chat-workspace-v1';
const COMPACT_CHAT_QUERY = '(max-width: 900px)';
const EMPTY_MESSAGES: ChatMessage[] = [];
const EMPTY_MEMBERS: MemberItem[] = [];
const EMPTY_FILES: SharedFileItem[] = [];

interface PersistedWorkspace {
  conversations: ConversationItem[];
  messagesByConv: Record<string, ChatMessage[]>;
  membersByConv: Record<string, MemberItem[]>;
  filesByConv: Record<string, SharedFileItem[]>;
  selectedId: string;
}

function loadWorkspace(): PersistedWorkspace {
  const fallback: PersistedWorkspace = {
    conversations: initialConversations,
    messagesByConv: initialMessages,
    membersByConv: initialMembersByConv,
    filesByConv: initialFilesByConv,
    selectedId: initialConversations[0].id,
  };

  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    if (!Array.isArray(parsed.conversations) || parsed.conversations.length === 0) {
      return fallback;
    }
    return {
      conversations: parsed.conversations,
      messagesByConv: parsed.messagesByConv ?? initialMessages,
      membersByConv: parsed.membersByConv ?? initialMembersByConv,
      filesByConv: parsed.filesByConv ?? initialFilesByConv,
      selectedId:
        typeof parsed.selectedId === 'string' &&
        parsed.conversations.some((c) => c.id === parsed.selectedId)
          ? parsed.selectedId
          : parsed.conversations[0].id,
    };
  } catch {
    return fallback;
  }
}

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
  const [workspace, setWorkspace] = useState(loadWorkspace);
  const latestWorkspace = useRef(workspace);
  const { conversations, messagesByConv, membersByConv, filesByConv, selectedId } = workspace;
  const [searchParams, setSearchParams] = useSearchParams();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<NavTab>('chat');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [panelOpen, setPanelOpen] = useState(true);
  const [compactLayout, setCompactLayout] =
    useState(() => window.matchMedia(COMPACT_CHAT_QUERY).matches);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [groupManagerState, setGroupManagerState] = useState<{
    conversationId: string;
    tab: GroupManageTab;
  } | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: 'Nguyễn Văn A',
    email: 'sv.uth@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
  });
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);

  const workspaceRef = useRef<HTMLElement>(null);
  const scrollPositions = useRef(new Map<string, ChatScrollPosition>());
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
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_KEY, String(darkMode));
    } catch {
      // Ignore storage errors in private mode
    }
  }, [darkMode]);

  useEffect(() => {
    function syncWorkspace(event: StorageEvent) {
      if (event.storageArea !== localStorage || event.key !== WORKSPACE_STORAGE_KEY || !event.newValue) return;
      const next = loadWorkspace();
      const { selectedId: activeId } = latestWorkspace.current;
      if (next.conversations.some((conversation) => conversation.id === activeId)) {
        next.selectedId = activeId;
      }
      latestWorkspace.current = next;
      setWorkspace(next);
    }

    window.addEventListener('storage', syncWorkspace);
    return () => window.removeEventListener('storage', syncWorkspace);
  }, []);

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

  const existingDirectUserIds = useMemo(
    () =>
      new Set(
        conversations
          .filter((conv) => !conv.isGroup && conv.directUserId)
          .map((conv) => conv.directUserId as string),
      ),
    [conversations],
  );

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filter === 'group' && !conv.isGroup) return false;
      if (filter === 'direct' && conv.isGroup) return false;
      if (!q) return true;
      return `${conv.name} ${conv.preview}`.toLowerCase().includes(q);
    });
  }, [conversations, search, filter]);

  const selectedConversation =
    conversations.find((c) => c.id === selectedId) ?? conversations[0];
  const currentMembers = membersByConv[selectedConversation.id] ?? EMPTY_MEMBERS;
  const currentFiles = filesByConv[selectedConversation.id] ?? EMPTY_FILES;
  const canManageGroup = selectedConversation.isGroup && Boolean(findCurrentGroupOwner(currentMembers));
  const inviteCode = searchParams.get('invite');
  const invitedGroup = inviteCode
    ? conversations.find((conversation) => conversation.isGroup && conversation.inviteCode === inviteCode)
    : undefined;

  const showingConversationList = compactLayout && mobileListOpen;
  const showingDetails = activeTab === 'chat'
    && !showingConversationList
    && (compactLayout ? mobileDetailsOpen : panelOpen);

  function commitWorkspace(next: PersistedWorkspace, requireStorage = false): boolean {
    try {
      localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      if (requireStorage) return false;
    }
    latestWorkspace.current = next;
    setWorkspace(next);
    return true;
  }

  function selectConversation(id: string) {
    const current = latestWorkspace.current;
    commitWorkspace({
      ...current,
      selectedId: id,
      conversations: current.conversations.map((conversation) =>
        conversation.id === id && conversation.unread ? { ...conversation, unread: 0 } : conversation,
      ),
    });
    setGroupManagerState(null);
    setMobileListOpen(false);
  }

  function handleSendMessage(text: string) {
    const current = latestWorkspace.current;
    const conversationId = selectedConversation.id;
    const time = getCurrentTime();
    const newMsg: ChatMessage = {
      id: `local-${createLocalId()}`,
      conversationId,
      mine: true,
      time,
      text,
      seen: false,
    };
    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: [...(current.messagesByConv[conversationId] ?? []), newMsg],
      },
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, preview: `Bạn: ${text}`, time } : conversation,
      ),
    });
  }

  function handleStartDirectChat(user: DirectoryUser) {
    const current = latestWorkspace.current;
    const existing = current.conversations.find(
      (conv) => !conv.isGroup && conv.directUserId === user.id,
    );
    if (existing) {
      if (filter === 'group') setFilter('all');
      selectConversation(existing.id);
      return;
    }

    const newId = `dm-${user.id}-${Date.now()}`;
    const newConv: ConversationItem = {
      id: newId,
      name: user.name,
      preview: 'Bắt đầu cuộc trò chuyện mới',
      time: getCurrentTime(),
      isGroup: false,
      directUserId: user.id,
      avatarKind: user.avatarKind,
      initials: user.initials,
    };

    commitWorkspace({
      ...current,
      selectedId: newId,
      conversations: [newConv, ...current.conversations],
      messagesByConv: { ...current.messagesByConv, [newId]: [] },
      filesByConv: { ...current.filesByConv, [newId]: [] },
    });
    if (filter === 'group') setFilter('all');
    setSearch('');
    setMobileListOpen(false);
  }

  function handleCreateGroup(payload: CreateGroupPayload) {
    const current = latestWorkspace.current;
    const newId = `grp-${Date.now()}`;
    const ownerMember: MemberItem = {
      id: `${newId}-owner`,
      userId: CURRENT_USER_ID,
      name: `${userProfile.name} (Bạn)`,
      role: 'Chủ nhóm',
      groupRole: 'OWNER',
      department: userProfile.department,
      email: userProfile.email,
      initials: getInitials(userProfile.name),
      avatarKind: 'person-teal',
    };
    const invitedMembers = payload.members.map((user) => memberFromDirectory(newId, user));
    const allMembers = [ownerMember, ...invitedMembers];

    const newGroup: ConversationItem = {
      id: newId,
      name: payload.name,
      preview: 'Nhóm vừa được tạo',
      time: getCurrentTime(),
      isGroup: true,
      avatarKind: 'users',
      avatarUrl: payload.avatarUrl,
      memberCount: allMembers.length,
      description: payload.description || undefined,
    };

    commitWorkspace({
      ...current,
      selectedId: newId,
      conversations: [newGroup, ...current.conversations],
      membersByConv: { ...current.membersByConv, [newId]: allMembers },
      messagesByConv: { ...current.messagesByConv, [newId]: [] },
      filesByConv: { ...current.filesByConv, [newId]: [] },
    });
    if (filter === 'direct') setFilter('all');
    setSearch('');
    setMobileListOpen(false);
  }

  function getOwnedGroup(conversationId: string) {
    const current = latestWorkspace.current;
    const conversation = current.conversations.find((item) => item.id === conversationId && item.isGroup);
    const members = current.membersByConv[conversationId] ?? EMPTY_MEMBERS;
    const owner = findCurrentGroupOwner(members);
    if (!conversation || !owner) return null;
    const actor = { userId: owner.userId, name: userProfile.name };
    return { conversation, members, actor };
  }

  function commitMembershipChange(
    conversationId: string,
    members: MemberItem[],
    events: GroupMembershipEvent[],
    openConversation = false,
  ) {
    const current = latestWorkspace.current;
    const notices = events.map((event) => createGroupMessage(conversationId, event));
    const latestNotice = notices[notices.length - 1];
    return commitWorkspace({
      ...current,
      selectedId: openConversation ? conversationId : current.selectedId,
      conversations: current.conversations.map((item) => item.id === conversationId ? {
        ...item,
        memberCount: members.length,
        preview: latestNotice.text,
        time: latestNotice.time,
        unread: openConversation ? 0 : item.unread,
      } : item),
      membersByConv: { ...current.membersByConv, [conversationId]: members },
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: [...(current.messagesByConv[conversationId] ?? []), ...notices],
      },
    }, true);
  }

  function handleAddMembers(conversationId: string, userIds: string[]) {
    const group = getOwnedGroup(conversationId);
    if (!group) return false;
    const existingIds = new Set(group.members.map((member) => member.userId));
    const additions = directoryUsers
      .filter((user) => userIds.includes(user.id) && !existingIds.has(user.id))
      .map((user) => memberFromDirectory(conversationId, user));
    if (!additions.length) return false;
    const occurredAt = new Date().toISOString();
    return commitMembershipChange(conversationId, [...group.members, ...additions], additions.map(
      ({ userId, name }) => ({ type: 'member-added', actor: group.actor, member: { userId, name }, occurredAt }),
    ));
  }

  function handleRemoveMember(conversationId: string, memberId: string) {
    const group = getOwnedGroup(conversationId);
    const target = group?.members.find((member) => member.id === memberId);
    if (!group || target?.groupRole !== 'MEMBER') return false;
    return commitMembershipChange(conversationId, group.members.filter((member) => member.id !== memberId), [{
      type: 'member-removed',
      actor: group.actor,
      member: { userId: target.userId, name: target.name },
      occurredAt: new Date().toISOString(),
    }]);
  }

  function handleUpdateGroup(conversationId: string, update: GroupInfoUpdate) {
    if (!getOwnedGroup(conversationId)) return false;
    const current = latestWorkspace.current;
    return commitWorkspace({
      ...current,
      conversations: current.conversations.map((item) => item.id === conversationId ? {
        ...item,
        name: update.name,
        description: update.description || undefined,
        avatarUrl: update.avatarUrl,
      } : item),
    }, true);
  }

  async function handleCopyInvite(conversationId: string) {
    const group = getOwnedGroup(conversationId);
    if (!group) return null;
    const code = group.conversation.inviteCode ?? createLocalId();
    if (!group.conversation.inviteCode) {
      const current = latestWorkspace.current;
      const saved = commitWorkspace({
        ...current,
        conversations: current.conversations.map((item) =>
          item.id === conversationId ? { ...item, inviteCode: code } : item,
        ),
      }, true);
      if (!saved) return null;
    }

    const url = new URL('/chat', window.location.origin);
    url.searchParams.set('invite', code);
    try {
      await navigator.clipboard.writeText(url.href);
      return { url: url.href, copied: true };
    } catch {
      return { url: url.href, copied: false };
    }
  }

  function closeInvite() {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('invite');
    setSearchParams(nextParams, { replace: true });
  }

  function handleJoinByInvite(userId: string) {
    const current = latestWorkspace.current;
    const group = inviteCode
      ? current.conversations.find((item) => item.isGroup && item.inviteCode === inviteCode)
      : undefined;
    const user = directoryUsers.find((item) => item.id === userId);
    if (!group || !user) return false;
    const members = current.membersByConv[group.id] ?? EMPTY_MEMBERS;
    if (members.some((member) => member.userId === userId)) return false;
    const joined = commitMembershipChange(group.id, [...members, memberFromDirectory(group.id, user)], [{
      type: 'invite-joined',
      member: { userId, name: user.name },
      occurredAt: new Date().toISOString(),
    }], true);
    if (!joined) return false;
    setFilter('all');
    setSearch('');
    setMobileListOpen(false);
    setMobileDetailsOpen(false);
    closeInvite();
    return true;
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
            onSelect={selectConversation}
            onSearchChange={setSearch}
            onFilterChange={setFilter}
            onOpenNewChat={() => setNewChatOpen(true)}
            onOpenCreateGroup={() => setCreateGroupOpen(true)}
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
              key={selectedConversation.id}
              conversation={selectedConversation}
              members={currentMembers}
              files={currentFiles}
              canManageGroup={canManageGroup}
              onClose={() => {
                const setOpen = compactLayout ? setMobileDetailsOpen : setPanelOpen;
                setOpen(false);
              }}
              onOpenGroupManager={(tab) => {
                if (tab === 'members' || canManageGroup) {
                  setGroupManagerState({ conversationId: selectedConversation.id, tab });
                }
              }}
              onCopyInvite={() => handleCopyInvite(selectedConversation.id)}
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

      {/* Popup tài khoản khi bấm Avatar */}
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

      <NewDirectChatDialog
        open={newChatOpen}
        existingDirectUserIds={existingDirectUserIds}
        onOpenChange={setNewChatOpen}
        onSelectUser={handleStartDirectChat}
        onSwitchToCreateGroup={() => setCreateGroupOpen(true)}
      />

      <CreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        onCreateGroup={handleCreateGroup}
      />

      {selectedConversation.isGroup && groupManagerState?.conversationId === selectedConversation.id && (
        <AddMemberModal
          key={groupManagerState.conversationId}
          initialTab={groupManagerState.tab}
          conversation={selectedConversation}
          members={currentMembers}
          canManageGroup={canManageGroup}
          onClose={() => setGroupManagerState(null)}
          onAddMembers={(userIds) => handleAddMembers(groupManagerState.conversationId, userIds)}
          onRemoveMember={(memberId) => handleRemoveMember(groupManagerState.conversationId, memberId)}
          onUpdateGroup={(update) => handleUpdateGroup(groupManagerState.conversationId, update)}
        />
      )}

      {searchParams.has('invite') && (
        <GroupInviteDialog
          key={inviteCode}
          conversation={invitedGroup}
          members={invitedGroup ? membersByConv[invitedGroup.id] ?? EMPTY_MEMBERS : EMPTY_MEMBERS}
          onClose={closeInvite}
          onJoin={handleJoinByInvite}
        />
      )}
    </main>
  );
}
