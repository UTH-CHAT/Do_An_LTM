import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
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
import { AvatarBadge } from './AvatarBadge';
import { SettingsModal, type UserProfile } from './SettingsModal';
import { AvatarUploadDialog } from './profile/AvatarUploadDialog';
import { ProfilePage } from './profile/ProfilePage';
import { SecurityPage } from './security/SecurityPage';
import {
  addGroupMembers,
  createGroupConversation,
  createOrGetDirectConversation,
  getInitialsFromName,
  isRealtimeRoom,
  leaveGroupConversation,
  pickAvatarKind,
  toRoomId,
  toServerId,
} from '@/services/conversations';
import { useRealtimeChat } from '@/hooks/useRealtimeChat';
import { INITIAL_HISTORY_STATE } from '@/services/messageHistory';
import type { AuthenticatedAccount } from '@/services/login';
import { archiveChatAttachment, StorageUnavailableError, type StoredFile } from '@/services/files';
import {
  AVATAR_ACCEPT,
  getCurrentProfile,
  getPublicName,
  updateProfileMock,
  uploadAvatarMock,
  type AccountProfile,
  type ProfileChanges,
} from '@/services/profile';
import { CallModal, type CallMode } from './chat/CallModal';
import { ContactsPanel } from './contacts/ContactsPanel';
import { FilesPage } from './files/FilesPage';
import { MeetingReminderBar } from './meetings/MeetingReminderBar';
import { MeetingsPanel, type InstantMeetingOptions } from './meetings/MeetingsPanel';
import { type ScheduleMeetingFormValues } from './meetings/ScheduleMeetingDialog';
import {
  generateMeetingCode,
  isMeetingInReminderWindow,
  loadMeetings,
  MEETINGS_STORAGE_KEY,
  type JoinPolicy,
  type MeetingItem,
} from '@/data/meetings';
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
  MAX_GROUP_MEMBERS,
  memberFromDirectory,
} from '@/data/groupMembership';
import {
  CURRENT_USER_ID,
  directoryUsers,
  initialConversations,
  initialFilesByConv,
  initialMembersByConv,
  initialMessages,
  type AttachmentItem,
  type ChatMessage,
  type ConversationItem,
  type DirectoryUser,
  type GroupMembershipEvent,
  type MemberItem,
  type MessageReplyRef,
  type SharedFileItem,
} from '@/data/mockChat';

import { CalendarPanel } from './calendar/CalendarPanel';
import { CalendarEventCard, EventDetailModal } from './calendar/EventDetails';
import { EventEditor, type EventDraft } from './calendar/EventEditor';
import {
  canViewEvent, dueFixtureReminders, eventState, fixtureMeeting, loadCalendarFixture, saveCalendarFixture,
  type CalendarEvent,
} from '@/data/calendarFixture';

const THEME_KEY = 'uth-chat-dark-mode';
const WORKSPACE_STORAGE_KEY = 'uth-chat-workspace-v1';
const DRAFTS_STORAGE_KEY = 'uth-chat-drafts-v1';

function loadDrafts(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}
const COMPACT_CHAT_QUERY = '(max-width: 900px)';
const EMPTY_MESSAGES: ChatMessage[] = [];
const EMPTY_MEMBERS: MemberItem[] = [];
const EMPTY_FILES: SharedFileItem[] = [];

interface PersistedWorkspace {
  conversations: ConversationItem[];
  messagesByConv: Record<string, ChatMessage[]>;
  membersByConv: Record<string, MemberItem[]>;
  filesByConv: Record<string, SharedFileItem[]>;
  pinnedConvIdsByUser: Record<string, string[]>;
  blockedConvIdsByUser?: Record<string, string[]>;
  selectedId: string;
}

const DEFAULT_PINNED_BY_USER: Record<string, string[]> = {
  [CURRENT_USER_ID]: initialConversations.filter((c) => c.pinned).map((c) => c.id),
};

function loadWorkspace(): PersistedWorkspace {
  const fallback: PersistedWorkspace = {
    conversations: initialConversations,
    messagesByConv: initialMessages,
    membersByConv: initialMembersByConv,
    filesByConv: initialFilesByConv,
    pinnedConvIdsByUser: DEFAULT_PINNED_BY_USER,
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
      pinnedConvIdsByUser: parsed.pinnedConvIdsByUser ?? DEFAULT_PINNED_BY_USER,
      blockedConvIdsByUser: parsed.blockedConvIdsByUser ?? {},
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
  account: AuthenticatedAccount;
  initialFriendEmail?: string;
  onLogout: () => void;
}

const UNSAVED_PROFILE_MESSAGE = 'Bạn có thay đổi hồ sơ chưa lưu. Rời trang và bỏ các thay đổi này?';
const UNSAVED_SECURITY_MESSAGE = 'Bạn đang nhập dở. Rời trang Bảo mật sẽ xóa dữ liệu vừa nhập. Tiếp tục?';

export function App({ account, onLogout, initialFriendEmail }: AppProps) {
  const [workspace, setWorkspace] = useState(loadWorkspace);
  const latestWorkspace = useRef(workspace);
  const { conversations, messagesByConv, membersByConv, filesByConv, selectedId } = workspace;
  // Phòng thật tách hẳn khỏi `workspace`: không lưu localStorage, không đồng bộ giữa các tab.
  const realtime = useRealtimeChat(account);
  // Kho tệp trên máy tách theo tài khoản; tài khoản demo không có id từ backend.
  const fileOwnerId = account.id ?? `demo:${account.identifier}`;
  const realtimeRoom = realtime.selectedRoom;
  const [searchParams, setSearchParams] = useSearchParams();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<NavTab>(initialFriendEmail ? 'contacts' : 'chat');
  const [focusSource, setFocusSource] = useState<StoredFile | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>(() =>
    searchParams.get('filter') === 'group' ? 'group' : 'all',
  );
  const [draftsByConv, setDraftsByConv] = useState<Record<string, string>>(loadDrafts);
  const [panelOpen, setPanelOpen] = useState(true);
  const [compactLayout, setCompactLayout] =
    useState(() => window.matchMedia(COMPACT_CHAT_QUERY).matches);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<{
    conversationId: string;
    mode: CallMode;
  } | null>(null);
  const [calendarEvents, setCalendarEvents] = useState(loadCalendarFixture);
  const [calendarDialog, setCalendarDialog] = useState<{ day: string; id?: string } | { id: string } | null>(null);
  const calendarFocus = useRef<HTMLElement | null>(null);
  const [meetings, setMeetings] = useState<MeetingItem[]>(loadMeetings);
  const [meetingNow, setMeetingNow] = useState<Date>(() => new Date());
  const [dismissedReminderIds, setDismissedReminderIds] = useState<Set<string>>(() => new Set());
  const [meetingNotice, setMeetingNotice] = useState<string | null>(null);
  const [pendingMeetCode, setPendingMeetCode] = useState<string | null>(() =>
    searchParams.get('meet'),
  );
  const [groupManagerState, setGroupManagerState] = useState<{
    conversationId: string;
    tab: GroupManageTab;
  } | null>(null);

  // Hồ sơ lấy từ tài khoản đang đăng nhập (mock thay cho GET /api/v1/users/me, xem services/profile.ts).
  const [accountProfile, setAccountProfile] = useState<AccountProfile>(() => getCurrentProfile(account));
  const userProfile = useMemo<UserProfile>(
    () => ({
      name: getPublicName(accountProfile),
      email: accountProfile.email,
      department: accountProfile.department,
    }),
    [accountProfile],
  );
  const userAvatarUrl = accountProfile.avatarUrl;
  const [profileOpen, setProfileOpen] = useState(false);
  // Trang Bảo mật & Quyền riêng tư mở trong vùng nội dung chính, cùng vị trí với trang hồ sơ.
  const [securityOpen, setSecurityOpen] = useState(false);
  // Sau khi đổi/đặt lại mật khẩu, Backend đã thu hồi mọi phiên: mọi điều hướng tiếp theo đều về đăng nhập.
  const sessionRevokedRef = useRef(false);
  const profileDirtyRef = useRef(false);
  const profileSavingRef = useRef(false);
  const [pendingAvatar, setPendingAvatar] = useState<{ key: number; file: File } | null>(null);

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
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setAccountMenuOpen(false);
      document.querySelector<HTMLElement>('[data-avatar-trigger="true"]')?.focus();
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    avatarMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

  // Cảnh báo khi đóng/tải lại tab trong lúc hồ sơ còn thay đổi chưa lưu.
  useEffect(() => {
    if (!profileOpen && !securityOpen) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!profileDirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [profileOpen, securityOpen]);

  const handleProfileDirtyChange = useCallback((dirty: boolean) => {
    profileDirtyRef.current = dirty;
  }, []);

  /** Trả về true nếu được phép rời trang hồ sơ (không có thay đổi hoặc người dùng đồng ý bỏ). */
  function confirmLeaveProfile() {
    if ((!profileOpen && !securityOpen) || !profileDirtyRef.current) return true;
    if (!window.confirm(securityOpen ? UNSAVED_SECURITY_MESSAGE : UNSAVED_PROFILE_MESSAGE)) return false;
    profileDirtyRef.current = false;
    return true;
  }

  /** Phiên đã bị Backend thu hồi thì không tiếp tục dùng giao diện cũ: chuyển về đăng nhập. */
  function endRevokedSession() {
    if (!sessionRevokedRef.current) return false;
    onLogout();
    return true;
  }

  function openProfilePage() {
    if (endRevokedSession()) return;
    if (securityOpen && !confirmLeaveProfile()) return;
    setAccountMenuOpen(false);
    setSettingsOpen(false);
    setSecurityOpen(false);
    setProfileOpen(true);
  }

  function closeProfilePage() {
    if (!confirmLeaveProfile()) return;
    setProfileOpen(false);
  }

  function openSecurityPage() {
    if (endRevokedSession()) return;
    if (profileOpen && !confirmLeaveProfile()) return;
    setAccountMenuOpen(false);
    setSettingsOpen(false);
    setProfileOpen(false);
    setSecurityOpen(true);
  }

  function closeSecurityPage() {
    if (endRevokedSession()) return;
    if (!confirmLeaveProfile()) return;
    setSecurityOpen(false);
  }

  const handleSessionRevoked = useCallback(() => {
    sessionRevokedRef.current = true;
    profileDirtyRef.current = false;
  }, []);

  function openAvatarPicker() {
    setAccountMenuOpen(false);
    fileInputRef.current?.click();
  }

  function handleLogoutRequest() {
    setAccountMenuOpen(false);
    if (!confirmLeaveProfile()) return;
    onLogout();
  }

  async function handleSaveProfile(changes: ProfileChanges) {
    if (profileSavingRef.current) throw new Error('Đang lưu, vui lòng chờ.');
    profileSavingRef.current = true;
    try {
      const saved = await updateProfileMock(accountProfile.studentCode, changes);
      setAccountProfile((prev) => ({ ...prev, ...saved }));
    } finally {
      profileSavingRef.current = false;
    }
  }

  async function handleUploadAvatar(file: File) {
    const avatarUrl = await uploadAvatarMock(file);
    setAccountProfile((prev) => ({ ...prev, avatarUrl }));
  }

  const closeAvatarDialog = useCallback(() => setPendingAvatar(null), []);

  function handleAccountMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = Array.from(
      avatarMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(current + step + items.length) % items.length]?.focus();
  }

  const existingDirectUserIds = useMemo(
    () =>
      new Set(
        conversations
          .filter((conv) => !conv.isGroup && conv.directUserId)
          .map((conv) => conv.directUserId as string),
      ),
    [conversations],
  );

  const pinnedConvIds = useMemo(
    () => new Set(workspace.pinnedConvIdsByUser[CURRENT_USER_ID] ?? []),
    [workspace.pinnedConvIdsByUser],
  );

  const blockedConvIds = useMemo(
    () => new Set(workspace.blockedConvIdsByUser?.[CURRENT_USER_ID] ?? []),
    [workspace.blockedConvIdsByUser],
  );

  /** Chỉ dùng cho danh sách bên trái. Chuyển tiếp, lịch, nhóm vẫn dùng `conversations` (phòng giả). */
  const listedConversations = useMemo(
    () => [...realtime.rooms, ...conversations],
    [realtime.rooms, conversations],
  );

  const visibleConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = listedConversations.filter((conv) => {
      if (filter === 'group' && !conv.isGroup) return false;
      if (filter === 'direct' && conv.isGroup) return false;
      if (!q) return true;
      return `${conv.name} ${conv.preview}`.toLowerCase().includes(q);
    });
    return [...filtered].sort((a, b) => {
      const aPinned = pinnedConvIds.has(a.id) ? 1 : 0;
      const bPinned = pinnedConvIds.has(b.id) ? 1 : 0;
      return bPinned - aPinned;
    });
  }, [listedConversations, search, filter, pinnedConvIds]);

  const selectedConversation =
    realtimeRoom ?? conversations.find((c) => c.id === selectedId) ?? conversations[0] ?? null;
  const currentMembers = useMemo(() => {
    if (!selectedConversation) return EMPTY_MEMBERS;
    if (realtimeRoom) {
      return (realtime.membersByRoom[selectedConversation.id] ?? []).map((member) => {
        const name = member.displayName?.trim() || member.identifier;
        return {
          id: member.id,
          userId: member.id,
          name,
          initials: getInitialsFromName(name),
          avatarKind: pickAvatarKind(member.id),
          role: 'Thành viên',
          title: 'Thành viên',
          groupRole: 'MEMBER' as const,
          email: member.identifier,
        };
      });
    }
    return membersByConv[selectedConversation.id] ?? EMPTY_MEMBERS;
  }, [membersByConv, realtime.membersByRoom, realtimeRoom, selectedConversation]);
  const currentFiles = selectedConversation
    ? filesByConv[selectedConversation.id] ?? EMPTY_FILES
    : EMPTY_FILES;
  const canManageGroup = Boolean(
    selectedConversation?.isGroup && !realtimeRoom && findCurrentGroupOwner(currentMembers),
  );
  const canAddRealtimeMembers = Boolean(selectedConversation?.isGroup && realtimeRoom);
  const isSelectedBlocked = Boolean(
    selectedConversation && !selectedConversation.isGroup && blockedConvIds.has(selectedConversation.id),
  );
  const inviteCode = searchParams.get('invite');
  const invitedGroup = inviteCode
    ? conversations.find((conversation) => conversation.isGroup && conversation.inviteCode === inviteCode)
    : undefined;

  const showingConversationList = compactLayout && mobileListOpen;
  const isChatThreadVisible =
    activeTab === 'chat' && !profileOpen && !securityOpen && !showingConversationList;
  const { setChatVisible } = realtime;

  useEffect(() => {
    setChatVisible(isChatThreadVisible);
  }, [isChatThreadVisible, setChatVisible]);

  useEffect(() => {
    if (realtime.roomsError) setMeetingNotice(realtime.roomsError);
  }, [realtime.roomsError]);

  const showingDetails = activeTab === 'chat'
    && !profileOpen
    && !securityOpen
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
    setFocusSource(null);
    if (isRealtimeRoom(id)) {
      realtime.select(id);
      setGroupManagerState(null);
      setMobileListOpen(false);
      setMobileDetailsOpen(false);
      return;
    }
    realtime.select(null);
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

  useEffect(() => {
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(draftsByConv));
    } catch {
      // Ignore storage quota errors
    }
  }, [draftsByConv]);

  function handleDraftChange(conversationId: string, value: string) {
    setDraftsByConv((prev) => {
      if (!value) {
        if (!(conversationId in prev)) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      }
      return { ...prev, [conversationId]: value };
    });
  }

  function handleSendMessage(
    text: string,
    attachment?: AttachmentItem,
    replyTo?: MessageReplyRef,
  ): string | null {
    if (realtimeRoom) {
      const rejected = realtime.send(realtimeRoom.id, text, attachment);
      if (!rejected && attachment) archiveSentAttachment(attachment, realtimeRoom.id, null);
      return rejected;
    }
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
      attachment,
      replyTo,
    };
    const previewLabel = text
      ? `Bạn: ${text}`
      : attachment
        ? `Bạn: [${attachment.kind === 'picture' ? 'Ảnh' : attachment.kind === 'video' ? 'Video' : attachment.kind === 'audio' ? 'Âm thanh' : 'Tệp'}] ${attachment.fileName}`
        : 'Bạn: Đã gửi một tệp';

    const nextFilesByConv = attachment
      ? {
          ...current.filesByConv,
          [conversationId]: [
            {
              id: `file-${createLocalId()}`,
              kind: attachment.kind,
              fileName: attachment.fileName,
              meta: `${attachment.size} · Hôm nay, ${time}`,
              downloadUrl: attachment.previewUrl,
            },
            ...(current.filesByConv[conversationId] ?? []),
          ],
        }
      : current.filesByConv;

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: [...(current.messagesByConv[conversationId] ?? []), newMsg],
      },
      conversations: current.conversations.map((conversation) =>
        conversation.id === conversationId ? { ...conversation, preview: previewLabel, time } : conversation,
      ),
      filesByConv: nextFilesByConv,
    });
    if (attachment) archiveSentAttachment(attachment, conversationId, newMsg.id);
    return null;
  }

  /**
   * Lưu bản sao xuống ổ cứng cho trang Tệp, sau khi tin đã gửi; lỗi lưu không ảnh hưởng việc gửi.
   * Phòng thật được nhận diện bằng `attachmentId` do backend cấp, phòng cục bộ bằng id tin nhắn.
   */
  function archiveSentAttachment(
    attachment: AttachmentItem,
    conversationId: string,
    localMessageId: string | null,
  ) {
    const source = attachment.file ?? attachment.previewUrl;
    const sourceId = localMessageId ?? attachment.attachmentId;
    if (!source || !sourceId) return;
    archiveChatAttachment(fileOwnerId, attachment.fileName, source, {
      conversationId,
      messageId: sourceId,
    }).catch((error: unknown) => {
      // Không có kho tệp thì bỏ qua, tin nhắn đã gửi bình thường.
      if (error instanceof StorageUnavailableError) return;
      const reason = error instanceof Error ? ` ${error.message}` : '';
      setMeetingNotice(`Chưa lưu được "${attachment.fileName}" vào mục Tệp.${reason}`);
    });
  }

  function findSourceMessage(file: StoredFile): ChatMessage | undefined {
    if (!file.conversationId || !file.messageId) return undefined;
    if (isRealtimeRoom(file.conversationId)) {
      return realtime.messagesByRoom[file.conversationId]?.find(
        (message) => message.attachment?.attachmentId === file.messageId,
      );
    }
    return messagesByConv[file.conversationId]?.find(
      (message) => message.id === file.messageId
        && !message.deletedForUserIds?.includes(CURRENT_USER_ID),
    );
  }

  function hasSourceMessage(file: StoredFile): boolean {
    if (!file.conversationId || !file.messageId) return false;
    // Lịch sử phòng thật tải theo trang, nên chỉ cần còn ở trong phòng là mở được.
    return isRealtimeRoom(file.conversationId)
      ? realtime.rooms.some((room) => room.id === file.conversationId)
      : conversations.some((item) => item.id === file.conversationId)
        && Boolean(findSourceMessage(file));
  }

  function openSourceMessage(file: StoredFile) {
    if (!file.conversationId || !hasSourceMessage(file)) return;
    selectConversation(file.conversationId);
    setFocusSource(file);
    if (!findSourceMessage(file)) {
      setMeetingNotice('Nếu chưa thấy tệp, hãy cuộn lên để tải tin nhắn cũ hơn.');
    }
    setActiveTab('chat');
  }

  function handleTogglePinConversation(conversationId: string) {
    const current = latestWorkspace.current;
    const currentList = current.pinnedConvIdsByUser[CURRENT_USER_ID] ?? [];
    const exists = currentList.includes(conversationId);
    const nextList = exists
      ? currentList.filter((id) => id !== conversationId)
      : [conversationId, ...currentList];

    commitWorkspace({
      ...current,
      pinnedConvIdsByUser: {
        ...current.pinnedConvIdsByUser,
        [CURRENT_USER_ID]: nextList,
      },
    });
  }

  function handleForwardMessage(targetConversationId: string, sourceMessage: ChatMessage) {
    if (sourceMessage.recalled || sourceMessage.groupEvent) return;
    const current = latestWorkspace.current;
    const time = getCurrentTime();
    const forwardedMsg: ChatMessage = {
      id: `fwd-${createLocalId()}`,
      conversationId: targetConversationId,
      mine: true,
      time,
      text: sourceMessage.text,
      seen: false,
      attachment: sourceMessage.attachment,
      forwarded: true,
    };

    const previewLabel = forwardedMsg.text
      ? `Bạn: ${forwardedMsg.text}`
      : forwardedMsg.attachment
        ? `Bạn: [Tệp] ${forwardedMsg.attachment.fileName}`
        : 'Bạn: Đã chuyển tiếp tin nhắn';

    const nextFilesByConv = forwardedMsg.attachment
      ? {
          ...current.filesByConv,
          [targetConversationId]: [
            {
              id: `file-${createLocalId()}`,
              kind: forwardedMsg.attachment.kind,
              fileName: forwardedMsg.attachment.fileName,
              meta: `${forwardedMsg.attachment.size} · Hôm nay, ${time}`,
              downloadUrl: forwardedMsg.attachment.previewUrl,
            },
            ...(current.filesByConv[targetConversationId] ?? []),
          ],
        }
      : current.filesByConv;

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [targetConversationId]: [
          ...(current.messagesByConv[targetConversationId] ?? []),
          forwardedMsg,
        ],
      },
      conversations: current.conversations.map((conv) =>
        conv.id === targetConversationId ? { ...conv, preview: previewLabel, time } : conv,
      ),
      filesByConv: nextFilesByConv,
    });
  }

  function handleTogglePinMessage(conversationId: string, messageId: string) {
    const current = latestWorkspace.current;
    const convMessages = current.messagesByConv[conversationId];
    if (!convMessages) return;

    const nextMessages = convMessages.map((msg) => {
      if (msg.id !== messageId || msg.recalled || msg.groupEvent) return msg;
      return msg.pinnedBy
        ? { ...msg, pinnedBy: undefined }
        : { ...msg, pinnedBy: { userId: CURRENT_USER_ID, userName: userProfile.name } };
    });

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: nextMessages,
      },
    });
  }

  function handleRecallMessage(conversationId: string, messageId: string) {
    const current = latestWorkspace.current;
    const convMessages = current.messagesByConv[conversationId];
    if (!convMessages) return;

    const nextMessages = convMessages.map((msg) => {
      if (msg.id !== messageId || !msg.mine || msg.recalled || msg.groupEvent) return msg;
      return {
        ...msg,
        text: 'Tin nhắn đã được thu hồi',
        recalled: true,
        attachment: undefined,
        reactionDetails: [],
        reactions: [],
        pinnedBy: undefined,
      };
    });

    const latestMsg = nextMessages[nextMessages.length - 1];
    const isLatestRecalled = latestMsg?.id === messageId && latestMsg.recalled;

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: nextMessages,
      },
      conversations: isLatestRecalled
        ? current.conversations.map((conv) =>
            conv.id === conversationId
              ? { ...conv, preview: 'Bạn đã thu hồi một tin nhắn' }
              : conv,
          )
        : current.conversations,
    });
  }

  function handleDeleteMessageForMe(conversationId: string, messageId: string) {
    const current = latestWorkspace.current;
    const convMessages = current.messagesByConv[conversationId];
    if (!convMessages) return;

    const nextMessages = convMessages.map((msg) => {
      if (msg.id !== messageId) return msg;
      const existing = msg.deletedForUserIds ?? [];
      if (existing.includes(CURRENT_USER_ID)) return msg;
      return {
        ...msg,
        deletedForUserIds: [...existing, CURRENT_USER_ID],
      };
    });

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: nextMessages,
      },
    });
  }

  function handleToggleReaction(conversationId: string, messageId: string, emoji: string) {
    const current = latestWorkspace.current;
    const convMessages = current.messagesByConv[conversationId];
    if (!convMessages) return;

    const nextMessages = convMessages.map((msg) => {
      if (msg.id !== messageId || msg.groupEvent) return msg;
      const existing = msg.reactionDetails ?? [];
      const alreadyReacted = existing.some(
        (item) => item.userId === CURRENT_USER_ID && item.emoji === emoji,
      );
      const nextReactions = alreadyReacted
        ? existing.filter(
            (item) => !(item.userId === CURRENT_USER_ID && item.emoji === emoji),
          )
        : [
            ...existing,
            {
              emoji,
              userId: CURRENT_USER_ID,
              userName: 'Bạn',
              userInitials: getInitials(userProfile.name),
              userAvatar: 'person-teal' as const,
            },
          ];

      return { ...msg, reactionDetails: nextReactions };
    });

    commitWorkspace({
      ...current,
      messagesByConv: {
        ...current.messagesByConv,
        [conversationId]: nextMessages,
      },
    });
  }

  function handleStartDirectChat(user: DirectoryUser) {
    if (account.id) {
      const controller = new AbortController();
      createOrGetDirectConversation(user.id, controller.signal)
        .then((summary) => {
          realtime.upsertRoom(summary);
          if (filter === 'group') setFilter('all');
          selectConversation(toRoomId(summary.id));
          setSearch('');
          setMobileListOpen(false);
        })
        .catch((err: unknown) => {
          setMeetingNotice(
            err instanceof Error ? err.message : 'Không thể tạo cuộc trò chuyện 1-1.',
          );
        });
      return;
    }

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
    realtime.select(null);
    if (filter === 'group') setFilter('all');
    setSearch('');
    setMobileListOpen(false);
  }

  function handleCreateGroup(payload: CreateGroupPayload) {
    if (account.id) {
      const controller = new AbortController();
      const memberIds = payload.members.map((member) => member.id);
      createGroupConversation(payload.name, memberIds, controller.signal)
        .then((summary) => {
          const roomId = toRoomId(summary.id);
          const groupName = summary.name ?? payload.name;
          const actor = { userId: account.id ?? '', name: userProfile.name };
          const occurredAt = new Date().toISOString();
          const addedMembers = summary.members.filter((m) => m.id !== account.id);
          const memberNames = addedMembers
            .map((m) => m.displayName?.trim() || m.identifier)
            .join(', ');

          realtime.upsertRoom(summary);
          realtime.appendSystemMessages(
            roomId,
            addedMembers.map((m) =>
              createGroupMessage(roomId, {
                type: 'member-added',
                actor,
                member: { userId: m.id, name: m.displayName?.trim() || m.identifier },
                occurredAt,
              }),
            ),
          );
          if (filter === 'group') setFilter('group');
          selectConversation(roomId);
          setSearch('');
          setMobileListOpen(false);
          setMeetingNotice(
            memberNames
              ? `Đã tạo nhóm "${groupName}" với ${memberNames}.`
              : `Đã tạo nhóm "${groupName}".`,
          );
        })
        .catch((err: unknown) => {
          setMeetingNotice(err instanceof Error ? err.message : 'Không thể tạo nhóm chat.');
        });
      return;
    }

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
    realtime.select(null);
    if (filter === 'direct') setFilter('all');
    setActiveTab('chat');
    setGroupManagerState(null);
    setSearch('');
    setMobileListOpen(false);
    setMobileDetailsOpen(false);
    setMeetingNotice(`Đã tạo nhóm "${payload.name}".`);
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
    if (isRealtimeRoom(conversationId)) {
      const controller = new AbortController();
      addGroupMembers(toServerId(conversationId), userIds, controller.signal)
        .then((summary) => {
          const actor = { userId: account.id ?? '', name: userProfile.name };
          const occurredAt = new Date().toISOString();
          const addedMembers = summary.members.filter((m) => userIds.includes(m.id));
          const addedNames = addedMembers
            .map((m) => m.displayName?.trim() || m.identifier)
            .join(', ');

          realtime.upsertRoom(summary);
          realtime.appendSystemMessages(
            conversationId,
            addedMembers.map((m) =>
              createGroupMessage(conversationId, {
                type: 'member-added',
                actor,
                member: { userId: m.id, name: m.displayName?.trim() || m.identifier },
                occurredAt,
              }),
            ),
          );
          setMeetingNotice(
            addedNames
              ? `Đã thêm ${addedNames} vào nhóm "${summary.name ?? 'nhóm'}".`
              : 'Đã thêm thành viên vào nhóm.',
          );
        })
        .catch((err: unknown) => {
          setMeetingNotice(
            err instanceof Error ? err.message : 'Không thể thêm thành viên vào nhóm.',
          );
        });
      return true;
    }
    const group = getOwnedGroup(conversationId);
    if (!group) return false;
    const existingIds = new Set(group.members.map((member) => member.userId));
    const candidates = directoryUsers.filter(
      (user) => userIds.includes(user.id) && !existingIds.has(user.id),
    );
    if (!candidates.length || group.members.length + candidates.length > MAX_GROUP_MEMBERS) {
      return false;
    }
    const additions = candidates.map((user) => memberFromDirectory(conversationId, user));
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

  function handleTransferOwnership(conversationId: string, memberId: string): boolean {
    const group = getOwnedGroup(conversationId);
    const target = group?.members.find((member) => member.id === memberId);
    if (!group || !target || target.groupRole !== 'MEMBER') return false;
    const nextMembers = group.members.map((member) => {
      if (member.userId === group.actor.userId) {
        return {
          ...member,
          groupRole: 'MEMBER' as const,
          role: member.role === 'Chủ nhóm' ? 'Thành viên' : member.role,
        };
      }
      if (member.id === memberId) {
        return {
          ...member,
          groupRole: 'OWNER' as const,
          role: member.role === 'Thành viên' ? 'Chủ nhóm' : member.role,
        };
      }
      return member;
    });
    const transferred = commitMembershipChange(conversationId, nextMembers, [{
      type: 'owner-transferred',
      actor: group.actor,
      member: { userId: target.userId, name: target.name },
      occurredAt: new Date().toISOString(),
    }]);
    if (transferred) setMeetingNotice(`Đã chuyển quyền chủ nhóm cho ${target.name}.`);
    return transferred;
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

  function clearDraft(conversationId: string) {
    setDraftsByConv((prev) => {
      if (!(conversationId in prev)) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
  }

  function withoutConversation(current: PersistedWorkspace, conversationId: string): PersistedWorkspace {
    const conversations = current.conversations.filter((item) => item.id !== conversationId);
    const messagesByConv = { ...current.messagesByConv };
    const membersByConv = { ...current.membersByConv };
    const filesByConv = { ...current.filesByConv };
    delete messagesByConv[conversationId];
    delete membersByConv[conversationId];
    delete filesByConv[conversationId];

    return {
      ...current,
      conversations,
      messagesByConv,
      membersByConv,
      filesByConv,
      pinnedConvIdsByUser: {
        ...current.pinnedConvIdsByUser,
        [CURRENT_USER_ID]: (current.pinnedConvIdsByUser[CURRENT_USER_ID] ?? []).filter(
          (id) => id !== conversationId,
        ),
      },
      blockedConvIdsByUser: {
        ...(current.blockedConvIdsByUser ?? {}),
        [CURRENT_USER_ID]: (current.blockedConvIdsByUser?.[CURRENT_USER_ID] ?? []).filter(
          (id) => id !== conversationId,
        ),
      },
      selectedId:
        current.selectedId === conversationId
          ? (conversations[0]?.id ?? '')
          : current.selectedId,
    };
  }

  function handleLeaveGroup(conversationId: string): boolean {
    if (isRealtimeRoom(conversationId)) {
      const controller = new AbortController();
      const roomName = realtime.rooms.find((room) => room.id === conversationId)?.name ?? 'nhóm';
      leaveGroupConversation(toServerId(conversationId), controller.signal)
        .then(() => {
          realtime.removeRoom(conversationId);
          setGroupManagerState(null);
          setMobileDetailsOpen(false);
          setMeetingNotice(`${userProfile.name} đã rời nhóm "${roomName}".`);
        })
        .catch((err: unknown) => {
          setMeetingNotice(err instanceof Error ? err.message : 'Không thể rời nhóm chat.');
        });
      return true;
    }

    const current = latestWorkspace.current;
    const conversation = current.conversations.find(
      (item) => item.id === conversationId && item.isGroup,
    );
    if (!conversation) return false;
    const members = current.membersByConv[conversationId] ?? EMPTY_MEMBERS;
    const me = members.find((member) => member.userId === CURRENT_USER_ID);
    if (!me) return false;
    // Owner phải chuyển quyền chủ nhóm trước khi rời nếu nhóm còn thành viên khác.
    if (me.groupRole === 'OWNER' && members.length > 1) return false;
    if (!commitWorkspace(withoutConversation(current, conversationId), true)) return false;
    clearDraft(conversationId);
    setGroupManagerState(null);
    setMobileDetailsOpen(false);
    setMeetingNotice(
      me.groupRole === 'OWNER'
        ? `Đã rời và giải tán nhóm "${conversation.name}".`
        : `Đã rời nhóm "${conversation.name}".`,
    );
    return true;
  }

  function handleDissolveGroup(conversationId: string): boolean {
    const group = getOwnedGroup(conversationId);
    if (!group) return false;
    if (!commitWorkspace(withoutConversation(latestWorkspace.current, conversationId), true)) {
      return false;
    }
    clearDraft(conversationId);
    setGroupManagerState(null);
    setMobileDetailsOpen(false);
    setMeetingNotice(`Đã giải tán nhóm "${group.conversation.name}".`);
    return true;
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
    realtime.select(null);
    setFilter('all');
    setSearch('');
    setMobileListOpen(false);
    setMobileDetailsOpen(false);
    closeInvite();
    return true;
  }

  const activeCallConversation = activeCall
    ? conversations.find((c) => c.id === activeCall.conversationId) ?? null
    : null;

  useEffect(() => {
    try {
      localStorage.setItem(MEETINGS_STORAGE_KEY, JSON.stringify(meetings));
    } catch {
      // Ignore storage quota errors
    }
  }, [meetings]);

  useEffect(() => {
    const meetParam = searchParams.get('meet');
    if (meetParam) {
      setActiveTab('calls');
      setPendingMeetCode(meetParam);
    }
  }, [searchParams]);

  useEffect(() => {
    const legacyGroupsTab = searchParams.get('tab') === 'groups';
    const groupFilter = searchParams.get('filter') === 'group';
    if (legacyGroupsTab || groupFilter) {
      setActiveTab('chat');
      setFilter('group');
    }
    if (legacyGroupsTab || searchParams.has('filter')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('tab');
      nextParams.delete('filter');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const timer = window.setInterval(() => setMeetingNow(new Date()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  const reminderMeetings = useMemo(
    () => meetings.filter((m) => isMeetingInReminderWindow(m, meetingNow)),
    [meetings, meetingNow],
  );

  useEffect(() => {
    if (!meetingNotice) return;
    const timer = window.setTimeout(() => setMeetingNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [meetingNotice]);

  function handleToggleBlockConversation(conversationId: string) {
    const current = latestWorkspace.current;
    const target = current.conversations.find((c) => c.id === conversationId);
    if (!target || target.isGroup) return;
    const existing = current.blockedConvIdsByUser?.[CURRENT_USER_ID] ?? [];
    const alreadyBlocked = existing.includes(conversationId);
    const nextList = alreadyBlocked
      ? existing.filter((id) => id !== conversationId)
      : [...existing, conversationId];

    commitWorkspace({
      ...current,
      blockedConvIdsByUser: {
        ...(current.blockedConvIdsByUser ?? {}),
        [CURRENT_USER_ID]: nextList,
      },
    });
    setMeetingNotice(
      alreadyBlocked
        ? `Đã bỏ chặn ${target.name}.`
        : `Đã chặn ${target.name}.`,
    );
  }

  function handleDeleteConversation(conversationId: string) {
    const current = latestWorkspace.current;
    const target = current.conversations.find((c) => c.id === conversationId);
    if (!target) return;

    commitWorkspace(withoutConversation(current, conversationId));
    clearDraft(conversationId);
    setGroupManagerState(null);
    setMobileDetailsOpen(false);
    setMeetingNotice(`Đã xóa đoạn chat với ${target.name}.`);
  }

  function handleStartCall(conversationId: string, mode: CallMode) {
    setActiveCall({ conversationId, mode });
  }

  function handleEndCall() {
    setActiveCall(null);
  }

  const calendarGroups = useMemo(() => conversations.filter((item) => item.isGroup).map((item) => ({
    id: item.id, name: item.name, members: membersByConv[item.id] ?? EMPTY_MEMBERS,
  })).filter((item) => item.members.some((member) => member.userId === CURRENT_USER_ID)), [conversations, membersByConv]);
  const visibleEvents = useMemo(() => calendarEvents.filter((event) =>
    canViewEvent(event, CURRENT_USER_ID, calendarGroups),
  ), [calendarEvents, calendarGroups]);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const storedEvents = loadCalendarFixture();
    const visibleIds = new Set(visibleEvents.map((event) => event.id));
    const reminders = dueFixtureReminders(storedEvents, visibleIds, meetingNow);
    if (!reminders.length) return;
    const reminderIds = new Set(reminders.map((event) => event.id));
    const next = storedEvents.map((event) => reminderIds.has(event.id)
      ? { ...event, remindedAt: meetingNow.toISOString() } : event);
    try {
      saveCalendarFixture(next);
    } catch {
      return;
    }
    setCalendarEvents(next);
    setMeetingNotice('Nhắc lịch mô phỏng · ' + reminders.map((event) => event.title).join(', '));
  }, [meetingNow, visibleEvents]);

  const selectedEvent = visibleEvents.find((event) => event.id === calendarDialog?.id);
  const calendarRooms = useMemo(() => visibleEvents.flatMap((event) => {
    const room = fixtureMeeting(event);
    return room ? [room] : [];
  }), [visibleEvents]);

  function openCalendarDialog(dialog: NonNullable<typeof calendarDialog>) {
    calendarFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setCalendarDialog(dialog);
  }

  function restoreCalendarFocus() {
    if (calendarFocus.current?.isConnected) calendarFocus.current.focus();
  }

  function storeCalendarEvents(next: CalendarEvent[]) {
    try {
      saveCalendarFixture(next);
    } catch {
      throw new Error('Không lưu được dữ liệu mô phỏng trên trình duyệt. Vui lòng thử lại.');
    }
    setCalendarEvents(next);
  }

  function saveCalendarEvent(draft: EventDraft, id?: string) {
    const existing = visibleEvents.find((event) => event.id === id);
    if (id && (!existing || existing.organizerId !== CURRENT_USER_ID
      || !['pending', 'due', 'upcoming', 'waiting'].includes(eventState(existing, new Date())))) {
      throw new Error('Sự kiện không còn có thể chỉnh sửa.');
    }
    const changedTime = existing && (existing.start !== draft.start || existing.end !== draft.end);
    const next: CalendarEvent = {
      ...draft,
      id: existing?.id ?? createLocalId(),
      organizerId: CURRENT_USER_ID,
      organizerName: userProfile.name,
      room: existing?.room ?? (draft.kind === 'meeting' ? { id: 'calendar-' + createLocalId(), status: 'upcoming' } : undefined),
      cancelled: false,
      remindedAt: !changedTime && existing?.reminder === draft.reminder ? existing.remindedAt : undefined,
      activity: existing ? (changedTime ? 'Đã đổi lịch sự kiện' : 'Đã cập nhật sự kiện') : 'Lời mời sự kiện',
    };
    const now = new Date();
    const remindNow = dueFixtureReminders([next], new Set([next.id]), now).length > 0;
    if (remindNow) next.remindedAt = now.toISOString();
    storeCalendarEvents(existing ? calendarEvents.map((event) => event.id === id ? next : event) : [...calendarEvents, next]);
    setCalendarDialog(null);
    if (remindNow) {
      setMeetingNotice('Nhắc lịch mô phỏng · ' + next.title);
    } else {
      setMeetingNotice((existing ? 'Đã cập nhật sự kiện mô phỏng · ' : 'Đã tạo sự kiện mô phỏng · ') + next.title);
    }
  }

  function changeCalendarEvent(event: CalendarEvent, update: Partial<CalendarEvent>) {
    try {
      storeCalendarEvents(calendarEvents.map((item) => item.id === event.id ? { ...item, ...update } : item));
      return true;
    } catch (error) {
      setMeetingNotice(error instanceof Error ? error.message : 'Không cập nhật được sự kiện.');
      return false;
    }
  }

  function openEventRoom(event: CalendarEvent) {
    const state = eventState(event, new Date());
    if (!event.room || (state !== 'live' && !(state === 'waiting' && event.organizerId === CURRENT_USER_ID))) return;
    if (state === 'waiting' && !changeCalendarEvent(event, { room: { ...event.room, status: 'live' } })) return;
    setCalendarDialog(null);
    setActiveTab('calls');
    setPendingMeetCode(event.room.id);
  }

  function clearMeetParam() {
    setPendingMeetCode(null);
    if (searchParams.has('meet')) {
      const next = new URLSearchParams(searchParams);
      next.delete('meet');
      setSearchParams(next, { replace: true });
    }
  }

  function handleCreateInstantMeeting(options?: InstantMeetingOptions): MeetingItem {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const startH = String(now.getHours()).padStart(2, '0');
    const startMin = String(now.getMinutes()).padStart(2, '0');
    const endDate = new Date(now.getTime() + 60 * 60 * 1000);
    const endH = String(endDate.getHours()).padStart(2, '0');
    const endMin = String(endDate.getMinutes()).padStart(2, '0');

    const created: MeetingItem = {
      id: `meet-${createLocalId()}`,
      code: generateMeetingCode(),
      title: options?.title.trim() || `Phòng họp của ${userProfile.name}`,
      description: '',
      date: `${y}-${m}-${d}`,
      startTime: `${startH}:${startMin}`,
      endTime: `${endH}:${endMin}`,
      hostUserId: CURRENT_USER_ID,
      hostName: userProfile.name,
      hostEmail: userProfile.email,
      joinPolicy: options?.joinPolicy ?? 'direct',
      invitedUserIds: [],
      status: 'live',
      participants: [
        {
          id: CURRENT_USER_ID,
          name: `${userProfile.name} (Bạn)`,
          email: userProfile.email,
          initials: getInitials(userProfile.name),
          avatarKind: 'person-teal',
          isHost: true,
          muted: false,
          cameraOn: false,
        },
      ],
      waitingRoom: [],
    };
    setMeetings((prev) => [created, ...prev]);
    return created;
  }

  function handleSaveScheduledMeeting(payload: ScheduleMeetingFormValues, editingId?: string) {
    if (editingId) {
      setMeetings((prev) =>
        prev.map((item) => {
          if (item.id !== editingId) return item;
          return {
            ...item,
            title: payload.title,
            description: payload.description,
            date: payload.date,
            startTime: payload.startTime,
            endTime: payload.endTime,
            joinPolicy: payload.joinPolicy,
            invitedUserIds: payload.invitedUserIds,
          };
        }),
      );
      setMeetingNotice('Đã cập nhật lịch cuộc họp.');
      return;
    }

    const invitedParticipants = payload.invitedUserIds
      .map((id) => directoryUsers.find((u) => u.id === id))
      .filter((u): u is DirectoryUser => Boolean(u))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        initials: u.initials,
        avatarKind: u.avatarKind,
        isHost: false,
        muted: true,
        cameraOn: false,
      }));

    const created: MeetingItem = {
      id: `meet-${createLocalId()}`,
      code: generateMeetingCode(),
      title: payload.title,
      description: payload.description,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      hostUserId: CURRENT_USER_ID,
      hostName: userProfile.name,
      hostEmail: userProfile.email,
      joinPolicy: payload.joinPolicy,
      invitedUserIds: payload.invitedUserIds,
      status: 'upcoming',
      participants: [
        {
          id: CURRENT_USER_ID,
          name: `${userProfile.name} (Bạn)`,
          email: userProfile.email,
          initials: getInitials(userProfile.name),
          avatarKind: 'person-teal',
          isHost: true,
          muted: false,
          cameraOn: false,
        },
        ...invitedParticipants,
      ],
      waitingRoom: [],
    };
    setMeetings((prev) => [created, ...prev]);
    setMeetingNotice(`Đã lên lịch cuộc họp "${payload.title}".`);
  }

  function handleEnterMeetingLive(meetingId: string) {
    setMeetings((prev) =>
      prev.map((item) =>
        item.id === meetingId && item.status === 'upcoming'
          ? { ...item, status: 'live' }
          : item,
      ),
    );
  }

  function handleEndMeetingForAll(meetingId: string, durationText: string) {
    setMeetings((prev) =>
      prev.map((item) =>
        item.id === meetingId
          ? { ...item, status: 'ended', durationText, waitingRoom: [] }
          : item,
      ),
    );
    setMeetingNotice('Đã kết thúc cuộc họp cho tất cả thành viên.');
  }

  function handleUpdateJoinPolicy(meetingId: string, policy: JoinPolicy) {
    setMeetings((prev) =>
      prev.map((item) => {
        if (item.id !== meetingId || item.hostUserId !== CURRENT_USER_ID) return item;
        return { ...item, joinPolicy: policy };
      }),
    );
    setMeetingNotice(
      policy === 'approval'
        ? 'Đã chuyển sang chế độ: Cần phê duyệt.'
        : 'Đã chuyển sang chế độ: Vào thẳng.',
    );
  }

  function handleApproveAttendee(meetingId: string, attendeeId: string) {
    setMeetings((prev) =>
      prev.map((item) => {
        if (item.id !== meetingId || item.hostUserId !== CURRENT_USER_ID) return item;
        const target = item.waitingRoom.find((w) => w.id === attendeeId);
        if (!target) return item;
        const alreadyIn = item.participants.some((p) => p.id === target.id);
        return {
          ...item,
          waitingRoom: item.waitingRoom.filter((w) => w.id !== attendeeId),
          participants: alreadyIn
            ? item.participants
            : [
                ...item.participants,
                {
                  id: target.id,
                  name: target.name,
                  email: target.email,
                  initials: target.initials,
                  avatarKind: target.avatarKind,
                  isHost: false,
                  muted: true,
                  cameraOn: false,
                },
              ],
        };
      }),
    );
    setMeetingNotice('Đã phê duyệt người tham gia vào phòng họp.');
  }

  function handleRejectAttendee(meetingId: string, attendeeId: string) {
    setMeetings((prev) =>
      prev.map((item) => {
        if (item.id !== meetingId || item.hostUserId !== CURRENT_USER_ID) return item;
        return {
          ...item,
          waitingRoom: item.waitingRoom.filter((w) => w.id !== attendeeId),
        };
      }),
    );
    setMeetingNotice('Đã từ chối yêu cầu tham gia.');
  }

  function handleSimulateJoinRequest(meetingId: string) {
    setMeetings((prev) =>
      prev.map((item) => {
        if (item.id !== meetingId || item.hostUserId !== CURRENT_USER_ID) return item;
        const usedIds = new Set([
          ...item.participants.map((p) => p.id),
          ...item.waitingRoom.map((w) => w.id),
        ]);
        const candidate = directoryUsers.find((u) => !usedIds.has(u.id));
        const nextAttendee = candidate
          ? {
              id: candidate.id,
              name: candidate.name,
              email: candidate.email,
              initials: candidate.initials,
              avatarKind: candidate.avatarKind,
              requestedAt: getCurrentTime(),
            }
          : {
              id: `guest-${createLocalId()}`,
              name: `Sinh viên UTH #${item.waitingRoom.length + 1}`,
              email: `sv${item.waitingRoom.length + 1}@sv.ut.edu.vn`,
              initials: 'SV',
              avatarKind: 'person-blue' as const,
              requestedAt: getCurrentTime(),
            };
        return {
          ...item,
          waitingRoom: [...item.waitingRoom, nextAttendee],
        };
      }),
    );
  }

  function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // Kiểm tra định dạng/dung lượng, xem trước và xác nhận diễn ra trong AvatarUploadDialog.
    setPendingAvatar((prev) => ({ key: (prev?.key ?? 0) + 1, file }));
    setAccountMenuOpen(false);
  }

  return (
    <>
    <main
      ref={workspaceRef}
      className={`app${showingDetails ? '' : ' closed'}`}
      data-chat-view={showingConversationList ? 'list' : 'thread'}
      data-active-tab={activeTab}
    >
      <Rail
        activeTab={activeTab}
        chatUnreadCount={realtime.totalUnread}
        settingsOpen={settingsOpen}
        userInitials={getInitials(userProfile.name)}
        userAvatarUrl={userAvatarUrl}
        onSelectTab={(tab) => {
          if (endRevokedSession()) return;
          if (!confirmLeaveProfile()) return;
          setProfileOpen(false);
          setSecurityOpen(false);
          setActiveTab(tab);
          setAccountMenuOpen(false);
          setSettingsOpen(false);
        }}
        onOpenSettings={() => {
          if (endRevokedSession()) return;
          setAccountMenuOpen(false);
          setSettingsOpen((prev) => !prev);
        }}
        onToggleAccountMenu={() => {
          if (endRevokedSession()) return;
          setSettingsOpen(false);
          setAccountMenuOpen((prev) => !prev);
        }}
      />

      {profileOpen ? (
        <ProfilePage
          profile={accountProfile}
          initials={getInitials(userProfile.name)}
          onBack={closeProfilePage}
          onChangeAvatar={openAvatarPicker}
          onSave={handleSaveProfile}
          onDirtyChange={handleProfileDirtyChange}
        />
      ) : securityOpen ? (
        <SecurityPage
          accountIdentifier={account.identifier}
          email={accountProfile.email}
          onBack={closeSecurityPage}
          onDirtyChange={handleProfileDirtyChange}
          onSessionRevoked={handleSessionRevoked}
          onRelogin={onLogout}
        />
      ) : activeTab === 'chat' ? (
        <>
          <ConversationList
            conversations={visibleConversations}
            allConversations={listedConversations}
            draftsByConv={{ ...draftsByConv, ...realtime.drafts }}
            pinnedConvIds={pinnedConvIds}
            selectedId={selectedConversation?.id ?? ''}
            search={search}
            filter={filter}
            onSelect={selectConversation}
            onTogglePinConversation={handleTogglePinConversation}
            onStartDirectChat={handleStartDirectChat}
            onSearchChange={setSearch}
            onFilterChange={setFilter}
            onOpenNewChat={() => setNewChatOpen(true)}
            onOpenCreateGroup={() => setCreateGroupOpen(true)}
          />
          {selectedConversation ? (
            <>
              <ChatPanel
                conversation={selectedConversation}
                allConversations={conversations}
                messages={(realtimeRoom ? realtime.messagesByRoom : messagesByConv)[selectedConversation.id] ?? EMPTY_MESSAGES}
                realtime={realtimeRoom ? {
                  status: realtime.status,
                  onRetryMessage: (messageId) => realtime.retry(realtimeRoom.id, messageId),
                  onReconnect: realtime.reconnect,
                  history: realtime.historyByRoom[realtimeRoom.id] ?? INITIAL_HISTORY_STATE,
                  onLoadOlder: realtime.loadOlder,
                  onRetryHistory: () => realtime.retryHistory(realtimeRoom.id),
                } : undefined}
                eventCards={!realtimeRoom && selectedConversation.isGroup ? visibleEvents.filter((event) => event.groupId === selectedConversation.id).map((event) => (
                  <CalendarEventCard key={event.id} event={event} groupName={selectedConversation.name} now={meetingNow}
                    mine={event.organizerId === CURRENT_USER_ID} onOpen={() => openCalendarDialog({ id: event.id })} />
                )) : undefined}
                panelOpen={showingDetails}
                onTogglePanel={() => {
                  const setOpen = compactLayout ? setMobileDetailsOpen : setPanelOpen;
                  setOpen((open) => !open);
                }}
                onSendMessage={handleSendMessage}
                draft={(realtimeRoom ? realtime.drafts : draftsByConv)[selectedConversation.id] ?? ''}
                onDraftChange={(value) => realtimeRoom
                  ? realtime.setDraft(realtimeRoom.id, value)
                  : handleDraftChange(selectedConversation.id, value)}
                onToggleReaction={(messageId, emoji) =>
                  handleToggleReaction(selectedConversation.id, messageId, emoji)
                }
                onForwardMessage={handleForwardMessage}
                onTogglePinMessage={(messageId) =>
                  handleTogglePinMessage(selectedConversation.id, messageId)
                }
                onRecallMessage={(messageId) =>
                  handleRecallMessage(selectedConversation.id, messageId)
                }
                onDeleteMessageForMe={(messageId) =>
                  handleDeleteMessageForMe(selectedConversation.id, messageId)
                }
                onStartCall={(mode) => handleStartCall(selectedConversation.id, mode)}
                isBlocked={isSelectedBlocked}
                onUnblock={() => handleToggleBlockConversation(selectedConversation.id)}
                scrollPositions={scrollPositions.current}
                visible={!showingConversationList}
                focusMessageId={focusSource?.conversationId === selectedConversation.id
                  ? findSourceMessage(focusSource)?.id
                  : null}
                onFocusMessageHandled={() => setFocusSource(null)}
                onShowConversations={compactLayout ? () => {
                  setMobileDetailsOpen(false);
                  setMobileListOpen(true);
                } : undefined}
              />
              {showingDetails && (
                <GroupDetails
                  key={selectedConversation.id}
                  conversation={selectedConversation}
                  messages={messagesByConv[selectedConversation.id] ?? EMPTY_MESSAGES}
                  members={currentMembers}
                  files={currentFiles}
                  canManageGroup={canManageGroup}
                  canAddMembers={canManageGroup || canAddRealtimeMembers}
                  isBlocked={isSelectedBlocked}
                  onClose={() => {
                    const setOpen = compactLayout ? setMobileDetailsOpen : setPanelOpen;
                    setOpen(false);
                  }}
                  onOpenGroupManager={(tab) => {
                    if (tab === 'members' || canManageGroup || (tab === 'add' && canAddRealtimeMembers)) {
                      setGroupManagerState({ conversationId: selectedConversation.id, tab });
                    }
                  }}
                  onCopyInvite={() => handleCopyInvite(selectedConversation.id)}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onToggleBlock={() => handleToggleBlockConversation(selectedConversation.id)}
                  onDeleteConversation={() => handleDeleteConversation(selectedConversation.id)}
                  onTransferOwnership={(memberId) =>
                    handleTransferOwnership(selectedConversation.id, memberId)
                  }
                  onLeaveGroup={() => handleLeaveGroup(selectedConversation.id)}
                  onDissolveGroup={() => handleDissolveGroup(selectedConversation.id)}
                />
              )}
            </>
          ) : (
            <section className="chat flex flex-col items-center justify-center p-8 text-center">
              <p className="text-base font-semibold text-foreground">
                Chưa có cuộc trò chuyện nào
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Bắt đầu cuộc trò chuyện mới với bạn bè hoặc nhóm UTH.
              </p>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="mt-4 rounded-xl bg-uth-deep px-4 py-2 text-sm font-semibold text-white hover:bg-uth-deeper"
              >
                Tạo cuộc trò chuyện mới
              </button>
            </section>
          )}
        </>
      ) : activeTab === 'contacts' ? (
        <ContactsPanel initialEmail={initialFriendEmail} />
      ) : activeTab === 'calls' ? (
        <MeetingsPanel
          meetings={meetings}
          calendarRooms={calendarRooms}
          calendarEntries={visibleEvents
            .filter((event) => event.kind === 'meeting'
              && !['ended', 'expired', 'cancelled'].includes(eventState(event, meetingNow)))
            .map((event) => ({
              id: event.id, title: event.title, start: event.start, end: event.end,
              roomId: event.room?.status === 'live' ? event.room.id : undefined,
            }))}
          onOpenCalendarEvent={(id) => openCalendarDialog({ id })}
          reminderMeetings={reminderMeetings}
          dismissedReminderIds={dismissedReminderIds}
          now={meetingNow}
          userName={userProfile.name}
          userInitials={getInitials(userProfile.name)}
          userEmail={userProfile.email}
          autoOpenCode={pendingMeetCode}
          onClearAutoOpenCode={clearMeetParam}
          onDismissReminder={(meetingId) => {
            setDismissedReminderIds((prev) => {
              const next = new Set(prev);
              next.add(meetingId);
              return next;
            });
          }}
          onCreateInstantMeeting={handleCreateInstantMeeting}
          onSaveScheduledMeeting={handleSaveScheduledMeeting}
          onEnterMeetingLive={(id) => {
            if (!calendarRooms.some((room) => room.id === id)) handleEnterMeetingLive(id);
          }}
          onEndMeetingForAll={(id, duration) => {
            const event = visibleEvents.find((item) => item.room?.id === id);
            if (event?.room) {
              if (event.organizerId === CURRENT_USER_ID && changeCalendarEvent(event, { room: { ...event.room, status: 'ended' } })) {
                setMeetingNotice('Đã kết thúc phòng họp mô phỏng.');
              }
            } else handleEndMeetingForAll(id, duration);
          }}
          onUpdateJoinPolicy={handleUpdateJoinPolicy}
          onApproveAttendee={handleApproveAttendee}
          onRejectAttendee={handleRejectAttendee}
          onSimulateJoinRequest={handleSimulateJoinRequest}
          onNotify={setMeetingNotice}
        />
      ) : activeTab === 'calendar' ? (
        <CalendarPanel events={visibleEvents} groups={calendarGroups} now={meetingNow}
          onCreate={(day) => openCalendarDialog({ day })} onOpen={(id) => openCalendarDialog({ id })} />
      ) : (
        <FilesPage
          key={fileOwnerId}
          ownerId={fileOwnerId}
          hasSourceMessage={hasSourceMessage}
          onOpenSource={openSourceMessage}
          onNotify={setMeetingNotice}
        />
      )}

      {calendarDialog && ('day' in calendarDialog ? (
        (!calendarDialog.id || selectedEvent) && <EventEditor key={calendarDialog.id ?? calendarDialog.day}
          day={calendarDialog.day} event={selectedEvent} groups={calendarGroups} userId={CURRENT_USER_ID}
          onSave={saveCalendarEvent} onClose={() => setCalendarDialog(null)} restoreFocus={restoreCalendarFocus} />
      ) : selectedEvent && (
        <EventDetailModal event={selectedEvent} group={calendarGroups.find((group) => group.id === selectedEvent.groupId)}
          now={meetingNow} userId={CURRENT_USER_ID}
          onClose={() => setCalendarDialog(null)} restoreFocus={restoreCalendarFocus}
          onEdit={() => setCalendarDialog({ id: selectedEvent.id, day: '' })}
          onCancel={() => {
            if (!window.confirm('Hủy sự kiện này?')) return;
            if (changeCalendarEvent(selectedEvent, { cancelled: true, activity: 'Đã hủy sự kiện' })) {
              setMeetingNotice('Đã cập nhật trạng thái hủy trong dữ liệu mô phỏng.');
            }
          }}
          onOpenChat={() => {
            selectConversation(selectedEvent.groupId);
            if (filter === 'direct') setFilter('all');
            setCalendarDialog(null);
            setActiveTab('chat');
          }}
          onRoom={() => openEventRoom(selectedEvent)} />
      ))}

      {/* Input ẩn dùng để chọn ảnh đại diện */}
      <input
        ref={fileInputRef}
        type="file"
        accept={AVATAR_ACCEPT}
        style={{ display: 'none' }}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleAvatarFileChange}
      />

      {pendingAvatar && (
        <AvatarUploadDialog
          key={pendingAvatar.key}
          file={pendingAvatar.file}
          onPickAnother={openAvatarPicker}
          onClose={closeAvatarDialog}
          onUpload={handleUploadAvatar}
        />
      )}

      {/* Popup tài khoản khi bấm Avatar */}
      {accountMenuOpen && (
        <div
          ref={avatarMenuRef}
          className="popup account-menu pf-scope"
          role="menu"
          aria-label="Tài khoản"
          onKeyDown={handleAccountMenuKeyDown}
        >
          <div className="account-menu-head">
            <AvatarBadge
              kind="person-teal"
              initials={getInitials(userProfile.name)}
              avatarUrl={userAvatarUrl ?? undefined}
            />
            <div>
              <strong>{userProfile.name}</strong>
              <small>{userProfile.email}</small>
            </div>
          </div>
          <div className="account-menu-divider" role="separator" />
          <button type="button" role="menuitem" onClick={openProfilePage}>
            <Icon name="user" size={18} />
            Thông tin cá nhân
            <Icon name="chevronRight" size={16} className="account-menu-chevron" />
          </button>
          <button type="button" role="menuitem" onClick={openAvatarPicker}>
            <Icon name="camera" size={18} />
            Cập nhật ảnh đại diện
          </button>
          <button type="button" role="menuitem" onClick={handleLogoutRequest}>
            <Icon name="logout" size={18} />
            Đăng xuất
          </button>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        darkMode={darkMode}
        onToggleDarkMode={setDarkMode}
        onOpenProfile={openProfilePage}
        onOpenSecurity={openSecurityPage}
        onClose={() => setSettingsOpen(false)}
      />

      <NewDirectChatDialog
        open={newChatOpen}
        useApiUsers={Boolean(account.id)}
        existingDirectUserIds={existingDirectUserIds}
        onOpenChange={setNewChatOpen}
        onSelectUser={handleStartDirectChat}
        onSwitchToCreateGroup={() => setCreateGroupOpen(true)}
      />

      <CreateGroupDialog
        open={createGroupOpen}
        useApiUsers={Boolean(account.id)}
        onOpenChange={setCreateGroupOpen}
        onCreateGroup={handleCreateGroup}
      />

      {selectedConversation?.isGroup && groupManagerState?.conversationId === selectedConversation.id && (
        <AddMemberModal
          key={groupManagerState.conversationId}
          initialTab={groupManagerState.tab}
          conversation={selectedConversation}
          members={currentMembers}
          canManageGroup={canManageGroup}
          canAddMembers={canManageGroup || canAddRealtimeMembers}
          useApiUsers={Boolean(realtimeRoom)}
          onClose={() => setGroupManagerState(null)}
          onAddMembers={(userIds) => handleAddMembers(groupManagerState.conversationId, userIds)}
          onRemoveMember={(memberId) => handleRemoveMember(groupManagerState.conversationId, memberId)}
          onUpdateGroup={(update) => handleUpdateGroup(groupManagerState.conversationId, update)}
        />
      )}

      {activeCall && activeCallConversation && (
        <CallModal
          open
          mode={activeCall.mode}
          conversation={activeCallConversation}
          members={membersByConv[activeCallConversation.id] ?? EMPTY_MEMBERS}
          currentUserName={userProfile.name}
          onEndCall={handleEndCall}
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

      {activeTab !== 'calls' && (
        <MeetingReminderBar
          meetings={reminderMeetings}
          now={meetingNow}
          dismissedIds={dismissedReminderIds}
          onJoinRoom={(meeting) => {
            if (endRevokedSession()) return;
            if (!confirmLeaveProfile()) return;
            setProfileOpen(false);
            setSecurityOpen(false);
            setActiveTab('calls');
            setPendingMeetCode(meeting.code);
          }}
          onDismiss={(meetingId) => {
            setDismissedReminderIds((prev) => {
              const next = new Set(prev);
              next.add(meetingId);
              return next;
            });
          }}
        />
      )}

      {meetingNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[70] rounded-xl bg-[#08493a] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {meetingNotice}
        </div>
      )}
    </main>
    </>
  );
}
