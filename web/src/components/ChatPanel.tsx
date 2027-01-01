import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type UIEvent,
} from 'react';
import {
  Ban,
  ChevronDown,
  ChevronUp,
  Crown,
  Download,
  FileText,
  Forward,
  Link2,
  Mic,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  ShieldOff,
  UserMinus,
  UserPlus,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import { describeGroupEvent, matchesMemberSearch } from '@/data/groupMembership';
import { saveFileWithPicker } from '@/lib/download';
import { toServerId } from '@/services/conversations';
import {
  downloadAttachment,
  fetchAttachmentPreviewUrl,
  uploadAttachment,
  validateRealtimeFile,
} from '@/services/attachments';
import {
  CURRENT_USER_ID,
  type AttachmentItem,
  type ChatMessage,
  type ConversationItem,
  type MessageDelivery,
  type MessageReaction,
  type MessageReplyRef,
} from '../data/mockChat';
import { formatDay } from '@/lib/messageTimeline';
import type { RoomHistoryState } from '@/services/messageHistory';
import type { RealtimeStatus } from '@/services/realtime';
import { cn } from '@/lib/utils';
import { AvatarBadge } from './AvatarBadge';
import {
  AttachmentMenu,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_IMAGES_PER_SEND,
} from './chat/AttachmentMenu';
import { ForwardMessageDialog } from './chat/ForwardMessageDialog';
import { ImageEditorDialog } from './chat/ImageEditorDialog';
import { MessageActionToolbar } from './chat/MessageActionToolbar';
import { MessageReactionBar } from './chat/MessageReactions';
import { ReactionDetailsDialog } from './chat/ReactionDetailsDialog';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Icon } from './Icons';

const EMPTY_REACTIONS: MessageReaction[] = [];

export interface ChatScrollPosition {
  top: number;
  followLatest: boolean;
  /** Tin đầu tiên đang thấy và khoảng cách từ nó tới mép trên khung nhìn. Chỉ dùng cho phòng thật. */
  anchor?: { messageId: string; offset: number };
}

const NEAR_BOTTOM_PX = 80;
/** Còn cách đầu khung chừng này thì tải thêm tin cũ. */
const LOAD_OLDER_PX = 120;

/** Vị trí tính trong vùng nội dung, không phụ thuộc vị trí cuộn và hiệu ứng đang chạy. */
function topWithin(content: HTMLElement, element: HTMLElement): number {
  return element.offsetParent === content
    ? element.offsetTop
    : element.offsetTop - content.offsetTop;
}

function findAnchor(viewport: HTMLElement, content: HTMLElement): ChatScrollPosition['anchor'] {
  for (const element of content.querySelectorAll<HTMLElement>('[data-message-id]')) {
    const top = topWithin(content, element);
    if (top + element.offsetHeight > viewport.scrollTop) {
      return { messageId: element.dataset.messageId ?? '', offset: top - viewport.scrollTop };
    }
  }
  return undefined;
}

/** Giữ nguyên tin đang đọc khi có tin chèn phía trên. Trả về false nếu không còn tin làm mốc. */
function restoreAnchor(
  viewport: HTMLElement,
  content: HTMLElement,
  anchor: ChatScrollPosition['anchor'],
): boolean {
  const element =
    anchor &&
    content.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(anchor.messageId)}"]`);
  if (!element) return false;
  viewport.scrollTop = topWithin(content, element) - anchor.offset;
  return true;
}

/** Chèn vạch ngày vào giữa hai tin khác ngày. */
function withDayLabels(messages: ChatMessage[]): (ChatMessage | { id: string; dayLabel: string })[] {
  let previous = '';
  return messages.flatMap((message) => {
    const dayLabel = message.sentAt ? formatDay(message.sentAt) : '';
    if (!dayLabel || dayLabel === previous) return [message];
    previous = dayLabel;
    return [{ id: `day-${message.id}`, dayLabel }, message];
  });
}

const groupEventIcons = {
  'member-added': UserPlus,
  'member-removed': UserMinus,
  'invite-joined': Link2,
  'member-left': UserMinus,
  'owner-transferred': Crown,
};

function GroupEventMessage({ event, time }: { event: NonNullable<ChatMessage['groupEvent']>; time: string }) {
  const EventIcon = groupEventIcons[event.type];
  const { actor, action, ending } = describeGroupEvent(event);
  const occurredAt = new Date(event.occurredAt);
  const olderDate = occurredAt.toDateString() !== new Date().toDateString()
    ? occurredAt.toLocaleDateString('vi-VN')
    : '';

  return (
    <article aria-label="Thông báo hệ thống" className="mx-auto max-w-full text-center font-sans">
      <div className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-uth-mint-soft px-2.5 py-1.5 text-xs leading-relaxed text-uth-deeper dark:bg-uth-deeper dark:text-uth-mint">
        <EventIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 break-words">
          {actor && <strong>{actor}</strong>}{action}<strong>{event.member.name}</strong>{ending}
        </p>
      </div>
      <time dateTime={event.occurredAt} className="mt-1 block text-[11px] text-muted-foreground">
        {olderDate ? `${time} · ${olderDate}` : time}
      </time>
    </article>
  );
}

const MESSAGE_URL_SPLIT = /(https?:\/\/[^\s<>"']+)/gi;
const EMOJI_ONLY_REGEX =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*\s*){1,3}$/u;

function isEmojiOnlyMessage(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && EMOJI_ONLY_REGEX.test(trimmed);
}

function highlightText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const segments = text.split(regex);
  return segments.map((seg, i) =>
    i % 2 === 1 ? (
      <mark
        key={i}
        className="rounded bg-amber-300/85 px-0.5 text-neutral-900 dark:bg-amber-400/50 dark:text-white"
      >
        {seg}
      </mark>
    ) : (
      seg
    ),
  );
}

function renderMessageText(text: string, isMine: boolean, searchQuery = '') {
  const parts = text.split(MESSAGE_URL_SPLIT);
  return parts.map((part, index) => {
    if (/^https?:\/\//i.test(part)) {
      const cleaned = part.replace(/[.,;!?)]+$/, '');
      const trailing = part.slice(cleaned.length);
      return (
        <span key={`${index}-${cleaned}`}>
          <a
            href={cleaned}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            className={cn(
              'cursor-pointer break-all underline underline-offset-2 transition-opacity hover:opacity-80',
              isMine ? 'text-white' : 'text-uth-deep dark:text-uth-mint',
            )}
          >
            {highlightText(cleaned, searchQuery)}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={index}>{highlightText(part, searchQuery)}</span>;
  });
}

function triggerDownload(
  attachment: AttachmentItem,
  onError?: (message: string) => void,
) {
  if (attachment.attachmentId) {
    void downloadAttachment(attachment.attachmentId, attachment.fileName, attachment.size).catch(
      (err: unknown) => {
        onError?.(err instanceof Error ? err.message : 'Không thể tải tệp xuống.');
      },
    );
    return;
  }
  void saveFileWithPicker(attachment.fileName, attachment.previewUrl, attachment.size);
}

function useResolvedPreviewUrl(attachment: AttachmentItem): string | undefined {
  const [fetchedUrl, setFetchedUrl] = useState<string | undefined>(undefined);
  const attachmentId = attachment.attachmentId;
  const shouldFetch =
    attachment.kind === 'picture' && !attachment.previewUrl && Boolean(attachmentId);

  useEffect(() => {
    if (!shouldFetch || !attachmentId) return;
    let active = true;
    fetchAttachmentPreviewUrl(attachmentId)
      .then((url) => {
        if (active) setFetchedUrl(url);
      })
      .catch(() => {
        // Ignore preview fetch failure; user can still download
      });
    return () => {
      active = false;
    };
  }, [attachmentId, shouldFetch]);

  return attachment.previewUrl ?? fetchedUrl;
}

function AttachmentView({
  attachment,
  onPreviewImage,
  onDownloadError,
}: {
  attachment: AttachmentItem;
  onPreviewImage: (attachment: AttachmentItem) => void;
  onDownloadError?: (message: string) => void;
}) {
  const resolvedPreviewUrl = useResolvedPreviewUrl(attachment);

  if (attachment.kind === 'picture' && resolvedPreviewUrl) {
    const previewAttachment =
      resolvedPreviewUrl === attachment.previewUrl
        ? attachment
        : { ...attachment, previewUrl: resolvedPreviewUrl };
    return (
      <div className="max-w-[320px] overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-sm">
        <button
          type="button"
          onClick={() => onPreviewImage(previewAttachment)}
          aria-label={`Xem toàn màn hình ảnh ${attachment.fileName}`}
          className="group/img relative block w-full cursor-pointer overflow-hidden bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
        >
          <img
            src={resolvedPreviewUrl}
            alt={attachment.fileName}
            className="max-h-64 w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.02] motion-reduce:transition-none"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover/img:opacity-100"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Xem ảnh
          </span>
        </button>
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-foreground">
          <span className="min-w-0 flex-1 truncate font-medium" title={attachment.fileName}>
            {attachment.fileName}
          </span>
          <span className="shrink-0 text-muted-foreground">{attachment.size}</span>
          <button
            type="button"
            onClick={() => triggerDownload(previewAttachment, onDownloadError)}
            title="Tải ảnh xuống"
            aria-label={`Tải ảnh ${attachment.fileName}`}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'video' && attachment.previewUrl) {
    return (
      <div className="max-w-[320px] overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-sm">
        <video
          src={attachment.previewUrl}
          controls
          className="max-h-64 w-full bg-black"
        />
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-foreground">
          <span className="min-w-0 flex-1 truncate font-medium" title={attachment.fileName}>
            {attachment.fileName}
          </span>
          <span className="shrink-0 text-muted-foreground">{attachment.size}</span>
          <button
            type="button"
            onClick={() => triggerDownload(attachment, onDownloadError)}
            title="Tải video xuống"
            aria-label={`Tải video ${attachment.fileName}`}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'audio' && attachment.previewUrl) {
    return (
      <div className="max-w-[300px] space-y-1.5 rounded-2xl border border-border bg-card p-2.5 text-foreground shadow-sm">
        <audio src={attachment.previewUrl} controls className="h-9 w-full max-w-[260px]" />
        <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
          <span className="min-w-0 flex-1 truncate font-medium" title={attachment.fileName}>
            {attachment.fileName}
          </span>
          <span className="shrink-0 text-muted-foreground">{attachment.size}</span>
          <button
            type="button"
            onClick={() => triggerDownload(attachment, onDownloadError)}
            title="Tải âm thanh xuống"
            aria-label={`Tải âm thanh ${attachment.fileName}`}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:text-uth-mint"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-[320px] items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-foreground shadow-sm">
      <span className={`filetype shrink-0 ${attachment.kind}`}>
        {attachment.kind === 'word' ? (
          'W'
        ) : attachment.kind === 'pdf' ? (
          'PDF'
        ) : attachment.kind === 'video' ? (
          <Video className="h-4 w-4" aria-hidden="true" />
        ) : attachment.kind === 'audio' ? (
          <Mic className="h-4 w-4" aria-hidden="true" />
        ) : attachment.kind === 'file' ? (
          <FileText className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Icon name="picture" />
        )}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <strong className="block truncate text-sm font-semibold text-foreground" title={attachment.fileName}>
          {attachment.fileName}
        </strong>
        <small className="block text-xs text-muted-foreground">{attachment.size}</small>
      </span>
      <button
        type="button"
        onClick={() => triggerDownload(attachment, onDownloadError)}
        className="icon shrink-0 cursor-pointer text-muted-foreground hover:text-uth-deep dark:hover:text-uth-mint"
        title="Tải tệp xuống"
        aria-label={`Tải tệp ${attachment.fileName}`}
      >
        <Icon name="download" />
      </button>
    </div>
  );
}

function formatPastedSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function handleScreenshotFilename(file: File): string {
  if (file.name && file.name !== 'image.png') return file.name;
  const now = new Date();
  const stamp = [
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  const ext = file.type.split('/')[1]?.split(';')[0] || 'png';
  return `Anh_chup_man_hinh_${stamp}.${ext}`;
}

const LOCKED_TITLE = 'Phòng này chưa hỗ trợ chức năng này';

const REALTIME_STATUS_TEXT: Record<Exclude<RealtimeStatus, 'ready' | 'auth-required'>, string> = {
  connecting: 'Đang kết nối tới máy chủ...',
  reconnecting: 'Mất kết nối. Đang kết nối lại...',
  failed: 'Không kết nối được tới máy chủ.',
};

/** Có giá trị khi đang mở phòng thật. Các chức năng backend chưa có sẽ bị khóa. */
export interface RealtimePanelState {
  status: RealtimeStatus;
  onRetryMessage: (messageId: string) => void;
  onReconnect: () => void;
  history: RoomHistoryState;
  onLoadOlder: (conversationId: string) => void;
  onRetryHistory: () => void;
}

function HistoryErrorBar({ status, history, onRetryHistory }: RealtimePanelState) {
  if (!history.error || status === 'auth-required') return null;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-amber-100 px-4 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100"
    >
      <span>{history.error}</span>
      <Button
        type="button"
        size="sm"
        onClick={onRetryHistory}
        className="h-7 shrink-0 bg-uth-deep text-xs font-semibold text-white hover:bg-uth-deeper"
      >
        Thử lại
      </Button>
    </div>
  );
}

/** Dòng trạng thái ở đầu khung tin: đang tải, đang tải thêm hoặc phòng trống. */
function historyNotice({ status, history }: RealtimePanelState, isEmpty: boolean): string | null {
  if (status === 'auth-required' || history.error) return null;
  if (history.loading) return 'Đang tải tin nhắn...';
  if (history.loadingOlder) return 'Đang tải tin cũ hơn...';
  return history.loaded && isEmpty ? 'Chưa có tin nhắn nào' : null;
}

function RealtimeStatusBar({ status, onReconnect }: RealtimePanelState) {
  // Hết phiên thì LoginPortalPage đưa về trang đăng nhập.
  if (status === 'ready' || status === 'auth-required') return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-amber-100 px-4 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100"
    >
      <span>{REALTIME_STATUS_TEXT[status]}</span>
      {status === 'failed' && (
        <Button
          type="button"
          size="sm"
          onClick={onReconnect}
          className="h-7 shrink-0 bg-uth-deep text-xs font-semibold text-white hover:bg-uth-deeper"
        >
          Kết nối lại
        </Button>
      )}
    </div>
  );
}

function DeliveryStatus({
  delivery,
  canRetry,
  onRetry,
}: {
  delivery: MessageDelivery;
  canRetry: boolean;
  onRetry: () => void;
}) {
  if (delivery.state === 'sending') return <span>· Đang gửi</span>;
  if (delivery.state === 'sent') return <span>· Đã gửi</span>;
  return (
    <span role="alert" className="inline-flex flex-wrap items-center gap-1 text-destructive">
      · Lỗi gửi: {delivery.reason}
      {delivery.retryable && (
        <button
          type="button"
          disabled={!canRetry}
          title={canRetry ? 'Gửi lại tin này' : 'Chờ kết nối lại để thử lại'}
          onClick={(event) => {
            event.stopPropagation();
            onRetry();
          }}
          className="cursor-pointer font-semibold underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Thử lại
        </button>
      )}
    </span>
  );
}

interface ChatPanelProps {
  conversation: ConversationItem;
  allConversations: ConversationItem[];
  messages: ChatMessage[];
  eventCards?: React.ReactNode;
  realtime?: RealtimePanelState;
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Trả về lý do nếu tin chưa được gửi, khi đó ô nhập giữ nguyên nội dung. */
  onSendMessage: (
    text: string,
    attachment?: AttachmentItem,
    replyTo?: MessageReplyRef,
  ) => string | null;
  draft: string;
  onDraftChange: (value: string) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onForwardMessage: (targetConversationId: string, message: ChatMessage) => void;
  onTogglePinMessage: (messageId: string) => void;
  onRecallMessage: (messageId: string) => void;
  onDeleteMessageForMe: (messageId: string) => void;
  onStartCall: (mode: 'audio' | 'video') => void;
  isBlocked: boolean;
  onUnblock: () => void;
  scrollPositions: Map<string, ChatScrollPosition>;
  visible: boolean;
  onShowConversations?: () => void;
  /** Tin nhắn cần cuộn tới khi mở hội thoại từ trang Tệp. */
  focusMessageId?: string | null;
  onFocusMessageHandled?: () => void;
}

export function ChatPanel({
  conversation,
  allConversations,
  messages,
  eventCards,
  realtime,
  panelOpen,
  onTogglePanel,
  onSendMessage,
  draft,
  onDraftChange,
  onToggleReaction,
  onForwardMessage,
  onTogglePinMessage,
  onRecallMessage,
  onDeleteMessageForMe,
  onStartCall,
  isBlocked,
  onUnblock,
  scrollPositions,
  visible,
  onShowConversations,
  focusMessageId,
  onFocusMessageHandled,
}: ChatPanelProps) {
  const [reactionModal, setReactionModal] = useState<{
    conversationId: string;
    messageId: string;
    initialFilter: string;
  } | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<{
    conversationId: string;
    items: AttachmentItem[];
  } | null>(null);
  const [uploadTasks, setUploadTasks] = useState<
    { id: string; conversationId: string; fileName: string; size: string; progress: number; controller: AbortController }[]
  >([]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [replyState, setReplyState] = useState<{
    conversationId: string;
    ref: MessageReplyRef;
  } | null>(null);
  const [forwardTarget, setForwardTarget] = useState<ChatMessage | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'recall' | 'delete-self';
    message: ChatMessage;
  } | null>(null);
  const [mobileActiveMsgId, setMobileActiveMsgId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [pinnedListOpen, setPinnedListOpen] = useState(false);
  const [msgSearchState, setMsgSearchState] = useState<{
    conversationId: string;
    open: boolean;
    query: string;
    activeIndex: number;
  } | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [composerError, setComposerError] = useState<{
    conversationId: string;
    text: string;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<AttachmentItem | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const messageContentRef = useRef<HTMLDivElement>(null);
  const addMoreImagesRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLInputElement>(null);
  const msgSearchInputRef = useRef<HTMLInputElement>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const conversationId = conversation.id;
  // Lỗi chỉ hiện ở phòng phát sinh, không theo người dùng sang phòng khác.
  const uploadError = composerError?.conversationId === conversationId ? composerError.text : '';
  const setUploadError = (text: string) => setComposerError(text ? { conversationId, text } : null);
  const sendDisabled = Boolean(realtime && realtime.status !== 'ready');

  const visibleMessages = messages.filter(
    (msg) => !msg.deletedForUserIds?.includes(CURRENT_USER_ID),
  );

  const notice = realtime ? historyNotice(realtime, visibleMessages.length === 0) : null;

  const isMsgSearchOpen =
    Boolean(msgSearchState?.open) && msgSearchState?.conversationId === conversationId;
  const msgSearchQuery = isMsgSearchOpen ? (msgSearchState?.query ?? '') : '';

  const matchedMessageIds = msgSearchQuery.trim()
    ? visibleMessages
        .filter(
          (msg) =>
            !msg.groupEvent &&
            !msg.recalled &&
            matchesMemberSearch(
              msgSearchQuery,
              `${msg.text} ${msg.attachment?.fileName ?? ''}`,
            ),
        )
        .map((msg) => msg.id)
    : [];

  const activeMatchIndex =
    matchedMessageIds.length > 0
      ? Math.min(msgSearchState?.activeIndex ?? 0, matchedMessageIds.length - 1)
      : -1;

  function toggleMsgSearch() {
    if (isMsgSearchOpen) {
      setMsgSearchState(null);
      return;
    }
    setMsgSearchState({
      conversationId,
      open: true,
      query: '',
      activeIndex: 0,
    });
    window.requestAnimationFrame(() => msgSearchInputRef.current?.focus());
  }

  function updateMsgSearchQuery(nextQuery: string) {
    const nextMatches = nextQuery.trim()
      ? visibleMessages
          .filter(
            (msg) =>
              !msg.groupEvent &&
              !msg.recalled &&
              matchesMemberSearch(
                nextQuery,
                `${msg.text} ${msg.attachment?.fileName ?? ''}`,
              ),
          )
          .map((msg) => msg.id)
      : [];
    const lastIdx = nextMatches.length > 0 ? nextMatches.length - 1 : 0;
    setMsgSearchState({
      conversationId,
      open: true,
      query: nextQuery,
      activeIndex: lastIdx,
    });
    if (nextMatches.length > 0) {
      jumpToMessage(nextMatches[lastIdx]);
    }
  }

  function stepMsgSearch(delta: -1 | 1) {
    if (matchedMessageIds.length === 0) return;
    const nextIdx =
      (activeMatchIndex + delta + matchedMessageIds.length) % matchedMessageIds.length;
    setMsgSearchState({
      conversationId,
      open: true,
      query: msgSearchQuery,
      activeIndex: nextIdx,
    });
    jumpToMessage(matchedMessageIds[nextIdx]);
  }

  const pinnedMessages = visibleMessages.filter(
    (msg) => Boolean(msg.pinnedBy) && !msg.recalled && !msg.groupEvent,
  );

  const activeReply =
    replyState && replyState.conversationId === conversationId ? replyState.ref : null;

  const activeAttachments =
    pendingAttachments && pendingAttachments.conversationId === conversationId
      ? pendingAttachments.items
      : [];

  const currentImageCount = activeAttachments.filter((a) => a.kind === 'picture').length;

  const editingAttachment =
    editingIndex !== null && activeAttachments[editingIndex]?.kind === 'picture'
      ? activeAttachments[editingIndex]
      : null;

  function startReply(msg: ChatMessage) {
    if (msg.recalled || msg.groupEvent) return;
    setReplyState({
      conversationId,
      ref: {
        messageId: msg.id,
        senderName: msg.mine ? 'Bạn' : msg.senderName ?? conversation.name,
        text: msg.text,
        attachmentName: msg.attachment?.fileName,
      },
    });
    composerInputRef.current?.focus();
  }

  function jumpToMessage(messageId: string) {
    const target = messageContentRef.current?.querySelector<HTMLElement>(
      `[data-message-id="${messageId}"]`,
    );
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId((current) => (current === messageId ? null : current));
    }, 1800);
  }

  function appendAttachments(newItems: AttachmentItem[]) {
    if (newItems.length === 0) return;
    setPendingAttachments((prev) => ({
      conversationId,
      items:
        prev && prev.conversationId === conversationId
          ? [...prev.items, ...newItems]
          : newItems,
    }));
  }

  function removePendingAttachment(index: number) {
    setPendingAttachments((prev) => {
      if (!prev || prev.conversationId !== conversationId) return prev;
      const next = prev.items.filter((_, idx) => idx !== index);
      return next.length > 0 ? { conversationId, items: next } : null;
    });
  }

  function updatePendingAttachment(index: number, updated: AttachmentItem) {
    setPendingAttachments((prev) => {
      if (!prev || prev.conversationId !== conversationId) return prev;
      return {
        conversationId,
        items: prev.items.map((item, idx) => (idx === index ? updated : item)),
      };
    });
  }

  function handleAddMoreImages(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((file) =>
      file.type.startsWith('image/'),
    );
    event.target.value = '';
    if (files.length === 0) return;

    const validFiles: File[] = [];
    let count = currentImageCount;
    let err = '';
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        err = `Ảnh "${file.name}" vượt quá giới hạn tối đa ${MAX_FILE_SIZE_MB} MB.`;
        continue;
      }
      if (count >= MAX_IMAGES_PER_SEND) {
        err = `Chỉ được tải lên tối đa ${MAX_IMAGES_PER_SEND} ảnh mỗi lần gửi.`;
        continue;
      }
      count += 1;
      validFiles.push(file);
    }
    setUploadError(err);
    if (validFiles.length === 0) return;

    Promise.all(
      validFiles.map(
        (file) =>
          new Promise<AttachmentItem>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
              resolve({
                kind: 'picture',
                fileName: file.webkitRelativePath || file.name,
                size: formatPastedSize(file.size),
                previewUrl:
                  typeof reader.result === 'string'
                    ? reader.result
                    : URL.createObjectURL(file),
              });
            };
            reader.readAsDataURL(file);
          }),
      ),
    ).then((items) => appendAttachments(items));
  }

  const activeReactionMessage =
    reactionModal && reactionModal.conversationId === conversationId
      ? messages.find((item) => item.id === reactionModal.messageId) ?? null
      : null;

  const history = realtime?.history;
  const onLoadOlder = realtime?.onLoadOlder;
  // Đổi theo `history` nên effect bên dưới cũng chạy lại khi dòng "Đang tải" xuất hiện hoặc biến mất.
  const maybeLoadOlder = useCallback(
    (viewport: HTMLElement) => {
      if (!history?.hasOlder || history.loadingOlder || history.error || !viewport.clientHeight) return;
      // Nội dung còn ngắn thì không cuộn được, phải tự tải thêm cho đủ chiều cao.
      const scrollable = viewport.scrollHeight - viewport.clientHeight;
      if (viewport.scrollTop < LOAD_OLDER_PX || scrollable < LOAD_OLDER_PX + NEAR_BOTTOM_PX) {
        onLoadOlder?.(conversationId);
      }
    },
    [conversationId, history, onLoadOlder],
  );

  useLayoutEffect(() => {
    const viewport = messagesRef.current;
    const content = messageContentRef.current;
    if (!visible || !viewport || !content) return;

    const saved = scrollPositions.get(conversationId);
    if (!saved || saved.followLatest) viewport.scrollTop = viewport.scrollHeight;
    else if (!restoreAnchor(viewport, content, saved.anchor)) viewport.scrollTop = saved.top;
    maybeLoadOlder(viewport);

    // Keep the bottom in view when wrapping, fonts or the keyboard resize the chat.
    const observer = new ResizeObserver(() => {
      if (!viewport.clientHeight) return;
      const position = scrollPositions.get(conversationId);
      if (position?.followLatest !== false) viewport.scrollTop = viewport.scrollHeight;
      else restoreAnchor(viewport, content, position.anchor);
    });
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [conversationId, maybeLoadOlder, messages, scrollPositions, visible]);

  const focusMessageRef = useRef<(messageId: string) => void>(() => {});
  useEffect(() => {
    focusMessageRef.current = (messageId) => {
      // Tắt chế độ bám cuối hội thoại, nếu không ResizeObserver sẽ kéo ngược xuống dưới.
      scrollPositions.set(conversationId, {
        top: messagesRef.current?.scrollTop ?? 0,
        followLatest: false,
      });
      jumpToMessage(messageId);
      onFocusMessageHandled?.();
    };
  });

  useEffect(() => {
    if (!focusMessageId || !visible) return;
    const timer = window.setTimeout(() => focusMessageRef.current(focusMessageId), 80);
    return () => window.clearTimeout(timer);
  }, [focusMessageId, visible]);

  function rememberScroll(event: UIEvent<HTMLDivElement>) {
    const { clientHeight, scrollHeight, scrollTop } = event.currentTarget;
    if (!visible || !clientHeight) return;
    scrollPositions.set(conversationId, {
      top: scrollTop,
      followLatest: scrollHeight - clientHeight - scrollTop <= NEAR_BOTTOM_PX,
      anchor:
        realtime && messageContentRef.current
          ? findAnchor(event.currentTarget, messageContentRef.current)
          : undefined,
    });
    maybeLoadOlder(event.currentTarget);
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const items = Array.from(event.clipboardData?.items ?? []);
    const imageItem = items.find(
      (item) => item.kind === 'file' && item.type.startsWith('image/'),
    );
    const pastedFile =
      imageItem?.getAsFile() ??
      Array.from(event.clipboardData?.files ?? []).find((file) =>
        file.type.startsWith('image/'),
      );

    if (!pastedFile) return;

    event.preventDefault();
    if (realtime) {
      const err = validateRealtimeFile(pastedFile);
      if (err) {
        setUploadError(err);
        return;
      }
      if (currentImageCount >= MAX_IMAGES_PER_SEND) {
        setUploadError(`Chỉ được tải lên tối đa ${MAX_IMAGES_PER_SEND} ảnh mỗi lần gửi.`);
        return;
      }
      setUploadError('');
      const targetConversationId = conversationId;
      setPendingAttachments((prev) => ({
        conversationId: targetConversationId,
        items: [
          ...(prev && prev.conversationId === targetConversationId ? prev.items : []),
          {
            kind: 'picture',
            fileName: handleScreenshotFilename(pastedFile),
            size: formatPastedSize(pastedFile.size),
            previewUrl: URL.createObjectURL(pastedFile),
            file: pastedFile,
          },
        ],
      }));
      return;
    }
    if (pastedFile.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(`Ảnh vượt quá giới hạn tối đa ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }
    if (currentImageCount >= MAX_IMAGES_PER_SEND) {
      setUploadError(`Chỉ được tải lên tối đa ${MAX_IMAGES_PER_SEND} ảnh mỗi lần gửi.`);
      return;
    }
    setUploadError('');
    const targetConversationId = conversationId;
    const reader = new FileReader();
    reader.onload = () => {
      const previewUrl =
        typeof reader.result === 'string'
          ? reader.result
          : URL.createObjectURL(pastedFile);
      setPendingAttachments((prev) => ({
        conversationId: targetConversationId,
        items: [
          ...(prev && prev.conversationId === targetConversationId ? prev.items : []),
          {
            kind: 'picture',
            fileName: handleScreenshotFilename(pastedFile),
            size: formatPastedSize(pastedFile.size),
            previewUrl,
          },
        ],
      }));
    };
    reader.readAsDataURL(pastedFile);
  }

  function scrollToLatest() {
    const viewport = messagesRef.current;
    scrollPositions.set(conversationId, {
      top: viewport?.scrollHeight ?? 0,
      followLatest: true,
    });
    window.requestAnimationFrame(() => {
      const el = messagesRef.current;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text && activeAttachments.length === 0) return;

    if (activeAttachments.length === 0) {
      const rejected = onSendMessage(text, undefined, activeReply ?? undefined);
      if (rejected) {
        setUploadError(rejected);
        return;
      }
    } else if (realtime) {
      const targetConversationId = conversationId;
      const serverId = toServerId(targetConversationId);
      const itemsToUpload = [...activeAttachments];
      const replyRef = activeReply ?? undefined;

      scrollToLatest();
      onDraftChange('');
      setPendingAttachments(null);
      setReplyState(null);
      setEditingIndex(null);
      setUploadError('');

      itemsToUpload.forEach((item, index) => {
        const file = item.file;
        if (!file) {
          onSendMessage(index === 0 ? text : '', item, index === 0 ? replyRef : undefined);
          return;
        }
        const taskId = `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`;
        const controller = new AbortController();
        setUploadTasks((prev) => [
          ...prev,
          {
            id: taskId,
            conversationId: targetConversationId,
            fileName: item.fileName,
            size: item.size,
            progress: 0,
            controller,
          },
        ]);

        void uploadAttachment(serverId, file, {
          signal: controller.signal,
          onProgress: (percent) => {
            setUploadTasks((prev) =>
              prev.map((task) => (task.id === taskId ? { ...task, progress: percent } : task)),
            );
          },
        })
          .then((uploaded) => {
            setUploadTasks((prev) => prev.filter((task) => task.id !== taskId));
            const sentError = onSendMessage(
              index === 0 ? text : '',
              { ...item, attachmentId: uploaded.id },
              index === 0 ? replyRef : undefined,
            );
            if (sentError) setUploadError(sentError);
          })
          .catch((err: unknown) => {
            setUploadTasks((prev) => prev.filter((task) => task.id !== taskId));
            if (index === 0 && text && !draftRef.current.trim()) {
              onDraftChange(text);
            }
            if (err instanceof DOMException && err.name === 'AbortError') return;
            setUploadError(
              err instanceof Error ? err.message : `Tải tệp "${item.fileName}" thất bại.`,
            );
          });
      });
      return;
    } else {
      activeAttachments.forEach((item, index) => {
        onSendMessage(index === 0 ? text : '', item, index === 0 ? (activeReply ?? undefined) : undefined);
      });
    }

    scrollToLatest();
    onDraftChange('');
    setPendingAttachments(null);
    setReplyState(null);
    setEditingIndex(null);
    setUploadError('');
  }

  return (
    <section className="chat" aria-label={`Hội thoại ${conversation.name}`}>
      <header className="chathead">
        {onShowConversations && (
          <button
            type="button"
            className="icon chat-back"
            aria-label="Danh sách trò chuyện"
            title="Danh sách trò chuyện"
            onClick={onShowConversations}
          >
            <Icon name="arrowLeft" size={19} />
          </button>
        )}
        <AvatarBadge
          kind={conversation.avatarKind}
          initials={conversation.initials}
          avatarUrl={conversation.avatarUrl}
        />
        <div key={conversationId} className="title chathead-pop">
          <strong>{conversation.name}</strong>
          <small>
            {conversation.isGroup
              ? `${conversation.memberCount ?? 0} thành viên`
              : 'Trò chuyện cá nhân'}
          </small>
        </div>

        <div className="tools">
          <button
            type="button"
            className="icon cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
            title={realtime ? LOCKED_TITLE : isBlocked ? 'Không thể gọi khi đã chặn' : 'Gọi video'}
            aria-label="Gọi video"
            disabled={isBlocked || Boolean(realtime)}
            onClick={() => onStartCall('video')}
          >
            <Icon name="video" />
          </button>
          <button
            type="button"
            className="icon cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
            title={realtime ? LOCKED_TITLE : isBlocked ? 'Không thể gọi khi đã chặn' : 'Gọi thoại'}
            aria-label="Gọi thoại"
            disabled={isBlocked || Boolean(realtime)}
            onClick={() => onStartCall('audio')}
          >
            <Icon name="phone" />
          </button>
          <button
            type="button"
            className={`icon${isMsgSearchOpen ? ' active' : ''}`}
            title="Tìm kiếm tin nhắn"
            aria-label="Tìm kiếm tin nhắn"
            aria-expanded={isMsgSearchOpen}
            onClick={toggleMsgSearch}
          >
            <Icon name="search" />
          </button>
          <button
            type="button"
            className={`icon${panelOpen ? ' active' : ''}`}
            title={panelOpen ? 'Ẩn thông tin nhóm' : 'Hiện thông tin nhóm'}
            aria-label="Ẩn/hiện thông tin nhóm"
            aria-expanded={panelOpen}
            onClick={onTogglePanel}
          >
            <Icon name="panel" />
          </button>
        </div>
      </header>

      {realtime && <RealtimeStatusBar {...realtime} />}
      {realtime && <HistoryErrorBar {...realtime} />}

      {/* Thanh tìm kiếm tin nhắn trong hội thoại */}
      {isMsgSearchOpen && (
        <div className="flex items-center gap-2 border-b border-border bg-card px-4 py-2.5">
          <div className="relative flex flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={msgSearchInputRef}
              value={msgSearchQuery}
              onChange={(event) => updateMsgSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setMsgSearchState(null);
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  stepMsgSearch(event.shiftKey ? -1 : 1);
                }
              }}
              placeholder="Tìm tin nhắn trong cuộc trò chuyện..."
              aria-label="Tìm tin nhắn trong cuộc trò chuyện"
              className="h-9 w-full rounded-full border border-input bg-background pl-9 pr-8 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
            />
            {msgSearchQuery && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm tin nhắn"
                onClick={() => {
                  updateMsgSearchQuery('');
                  msgSearchInputRef.current?.focus();
                }}
                className="absolute right-2 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
            {msgSearchQuery.trim()
              ? matchedMessageIds.length > 0
                ? `${activeMatchIndex + 1}/${matchedMessageIds.length}`
                : '0 kết quả'
              : ''}
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={matchedMessageIds.length === 0}
              onClick={() => stepMsgSearch(-1)}
              title="Kết quả trước (Shift+Enter)"
              aria-label="Kết quả trước"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={matchedMessageIds.length === 0}
              onClick={() => stepMsgSearch(1)}
              title="Kết quả tiếp theo (Enter)"
              aria-label="Kết quả tiếp theo"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMsgSearchState(null)}
              title="Đóng tìm kiếm"
              aria-label="Đóng tìm kiếm"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Thanh Tin nhắn đã ghim ở đầu khung Chat */}
      {pinnedMessages.length > 0 && (() => {
        const latestPinned = pinnedMessages[pinnedMessages.length - 1];
        const pinnedPreview =
          latestPinned.text ||
          (latestPinned.attachment ? `[Tệp] ${latestPinned.attachment.fileName}` : 'Tin nhắn');
        return (
          <div className="border-b border-border bg-uth-mint-soft/75 px-4 py-2 text-xs text-foreground dark:bg-uth-deeper/70">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => jumpToMessage(latestPinned.id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line rounded-lg"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-uth-deep/10 text-uth-deep dark:bg-uth-mint/15 dark:text-uth-mint">
                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-uth-deep dark:text-uth-mint">
                    Tin nhắn đã ghim · Ghim bởi {latestPinned.pinnedBy?.userName}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {pinnedPreview}
                  </span>
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {pinnedMessages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPinnedListOpen((prev) => !prev)}
                    aria-expanded={pinnedListOpen}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-card px-2 py-1 text-[11px] font-semibold text-foreground shadow-sm hover:bg-muted"
                  >
                    +{pinnedMessages.length - 1}
                    <ChevronDown
                      className={cn(
                        'h-3 w-3 transition-transform',
                        pinnedListOpen && 'rotate-180',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  title="Bỏ ghim tin nhắn"
                  aria-label="Bỏ ghim tin nhắn"
                  onClick={() => onTogglePinMessage(latestPinned.id)}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-black/10 hover:text-foreground"
                >
                  <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {pinnedListOpen && pinnedMessages.length > 1 && (
              <div className="mt-2 space-y-1 border-t border-border/60 pt-2">
                {pinnedMessages.slice(0, -1).reverse().map((pinned) => (
                  <div
                    key={pinned.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-card/80 px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        jumpToMessage(pinned.id);
                        setPinnedListOpen(false);
                      }}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <span className="block truncate font-medium text-foreground">
                        {pinned.text || `[Tệp] ${pinned.attachment?.fileName ?? ''}`}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        Ghim bởi {pinned.pinnedBy?.userName}
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Bỏ ghim"
                      aria-label="Bỏ ghim tin nhắn"
                      onClick={() => onTogglePinMessage(pinned.id)}
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      <div
        className="messages"
        ref={messagesRef}
        role="region"
        aria-label="Lịch sử tin nhắn"
        tabIndex={0}
        onScroll={rememberScroll}
        onClick={() => {
          if (mobileActiveMsgId) setMobileActiveMsgId(null);
        }}
      >
        <div
          key={conversationId}
          className="messages-content chat-thread-pop"
          ref={messageContentRef}
        >
          {!realtime && <div className="date">Hôm nay</div>}
          {notice && <div className="date" role="status">{notice}</div>}

          {(realtime ? withDayLabels(visibleMessages) : visibleMessages).map((msg) => {
            if ('dayLabel' in msg) {
              return <div key={msg.id} className="date">{msg.dayLabel}</div>;
            }
            if (msg.groupEvent) {
              return <GroupEventMessage key={msg.id} event={msg.groupEvent} time={msg.time} />;
            }

            const reactions = msg.recalled ? EMPTY_REACTIONS : (msg.reactionDetails ?? EMPTY_REACTIONS);
            const isHighlighted = highlightedMsgId === msg.id;
            const isMobileSelected = mobileActiveMsgId === msg.id;

            const replyQuoteBlock = msg.replyTo && !msg.recalled ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  jumpToMessage(msg.replyTo!.messageId);
                }}
                className={cn(
                  'mb-1 flex max-w-[300px] cursor-pointer flex-col items-start rounded-xl border-l-4 border-uth-deep bg-uth-mint-soft/75 px-3 py-1.5 text-left text-xs transition-colors hover:bg-uth-mint/80 dark:border-uth-line dark:bg-uth-deeper/80',
                )}
              >
                <span className="flex items-center gap-1 font-semibold text-uth-deep dark:text-uth-mint">
                  <Reply className="h-3 w-3" aria-hidden="true" />
                  Trả lời {msg.replyTo.senderName}
                </span>
                <span className="line-clamp-1 text-muted-foreground">
                  {msg.replyTo.text ||
                    (msg.replyTo.attachmentName
                      ? `[Tệp] ${msg.replyTo.attachmentName}`
                      : 'Tin nhắn gốc')}
                </span>
              </button>
            ) : null;

            const forwardedLabel = msg.forwarded && !msg.recalled ? (
              <span className="mb-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Forward className="h-3 w-3" aria-hidden="true" />
                Đã chuyển tiếp
              </span>
            ) : null;

            if (msg.mine) {
              return (
                <article
                  key={msg.id}
                  data-message-id={msg.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMobileActiveMsgId((prev) => (prev === msg.id ? null : msg.id));
                  }}
                  className={cn(
                    'mine group/msg rounded-2xl transition-shadow duration-300',
                    isHighlighted && 'ring-2 ring-uth-line ring-offset-2',
                  )}
                >
                  {forwardedLabel}
                  {replyQuoteBlock}
                  <div className="flex items-center justify-end gap-1.5">
                    {!realtime && <MessageActionToolbar
                      message={msg}
                      reactions={reactions}
                      align="right"
                      forceVisible={isMobileSelected}
                      onToggleReaction={(emoji) => onToggleReaction(msg.id, emoji)}
                      onReply={() => startReply(msg)}
                      onForward={() => setForwardTarget(msg)}
                      onTogglePin={() => onTogglePinMessage(msg.id)}
                      onRequestRecall={() => setConfirmAction({ type: 'recall', message: msg })}
                      onRequestDeleteForMe={() =>
                        setConfirmAction({ type: 'delete-self', message: msg })
                      }
                    />}
                    <div className="flex flex-col items-end gap-1.5">
                      {msg.recalled ? (
                        <div className="rounded-2xl border border-border bg-muted/60 px-3.5 py-2 text-sm italic text-muted-foreground">
                          Tin nhắn đã được thu hồi
                        </div>
                      ) : (
                        <>
                          {msg.text &&
                            (isEmojiOnlyMessage(msg.text) && !msg.attachment ? (
                              <div className="emoji-only-msg" aria-label={`Biểu cảm ${msg.text.trim()}`}>
                                {msg.text.trim()}
                              </div>
                            ) : (
                              <div className="bubble">{renderMessageText(msg.text, true, msgSearchQuery)}</div>
                            ))}
                          {msg.attachment && (
                            <AttachmentView
                              attachment={msg.attachment}
                              onPreviewImage={setLightboxImage}
                              onDownloadError={setUploadError}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {!msg.recalled && (
                    <MessageReactionBar
                      reactions={reactions}
                      align="right"
                      onToggleQuickLike={() => onToggleReaction(msg.id, '👍')}
                      onOpenDetails={(emoji) =>
                        setReactionModal({
                          conversationId,
                          messageId: msg.id,
                          initialFilter: emoji ?? 'all',
                        })
                      }
                    />
                  )}
                  <div className="mine-meta">
                    {msg.pinnedBy && !msg.recalled && (
                      <span className="inline-flex items-center gap-0.5 text-uth-deep dark:text-uth-mint">
                        <Pin className="h-3 w-3" aria-hidden="true" />
                        Đã ghim ·
                      </span>
                    )}
                    <span>{msg.time}</span>
                    {msg.delivery ? (
                      msg.delivery.state === 'sent' && msg.seen ? (
                        <span className="seen-icon" title="Đã xem">
                          <Icon name="checkDouble" size={15} />
                          Đã xem
                        </span>
                      ) : (
                        <DeliveryStatus
                          delivery={msg.delivery}
                          canRetry={realtime?.status === 'ready'}
                          onRetry={() => realtime?.onRetryMessage(msg.id)}
                        />
                      )
                    ) : !msg.recalled && (msg.seen ? (
                      <span className="seen-icon" title="Đã xem">
                        <Icon name="checkDouble" size={15} />
                        Đã xem
                      </span>
                    ) : (
                      <span>· Đã gửi</span>
                    ))}
                  </div>
                </article>
              );
            }

            return (
              <article
                key={msg.id}
                data-message-id={msg.id}
                onClick={(event) => {
                  event.stopPropagation();
                  setMobileActiveMsgId((prev) => (prev === msg.id ? null : msg.id));
                }}
                className={cn(
                  'message group/msg rounded-2xl transition-shadow duration-300',
                  isHighlighted && 'ring-2 ring-uth-line ring-offset-2',
                )}
              >
                <AvatarBadge
                  kind={msg.senderAvatar ?? 'person-teal'}
                  initials={msg.senderInitials}
                  size="small"
                />
                <div className="msgcontent">
                  <div className="sender">
                    <b>{msg.senderName}</b>
                    <small>{msg.time}</small>
                    {msg.pinnedBy && !msg.recalled && (
                      <small className="inline-flex items-center gap-0.5 text-uth-deep dark:text-uth-mint">
                        · <Pin className="h-3 w-3" aria-hidden="true" /> Đã ghim
                      </small>
                    )}
                  </div>
                  {forwardedLabel}
                  {replyQuoteBlock}
                  <div className="flex items-center gap-1.5">
                    <div className="flex flex-col items-start gap-1.5">
                      {msg.recalled ? (
                        <div className="rounded-2xl border border-border bg-muted/60 px-3.5 py-2 text-sm italic text-muted-foreground">
                          Tin nhắn đã được thu hồi
                        </div>
                      ) : (
                        <>
                          {msg.text &&
                            (isEmojiOnlyMessage(msg.text) && !msg.attachment ? (
                              <div className="emoji-only-msg" aria-label={`Biểu cảm ${msg.text.trim()}`}>
                                {msg.text.trim()}
                              </div>
                            ) : (
                              <div className="bubble">{renderMessageText(msg.text, false, msgSearchQuery)}</div>
                            ))}
                          {msg.attachment && (
                            <AttachmentView
                              attachment={msg.attachment}
                              onPreviewImage={setLightboxImage}
                              onDownloadError={setUploadError}
                            />
                          )}
                        </>
                      )}
                    </div>
                    {!realtime && <MessageActionToolbar
                      message={msg}
                      reactions={reactions}
                      align="left"
                      forceVisible={isMobileSelected}
                      onToggleReaction={(emoji) => onToggleReaction(msg.id, emoji)}
                      onReply={() => startReply(msg)}
                      onForward={() => setForwardTarget(msg)}
                      onTogglePin={() => onTogglePinMessage(msg.id)}
                      onRequestRecall={() => setConfirmAction({ type: 'recall', message: msg })}
                      onRequestDeleteForMe={() =>
                        setConfirmAction({ type: 'delete-self', message: msg })
                      }
                    />}
                  </div>
                  {!msg.recalled && (
                    <MessageReactionBar
                      reactions={reactions}
                      align="left"
                      onToggleQuickLike={() => onToggleReaction(msg.id, '👍')}
                      onOpenDetails={(emoji) =>
                        setReactionModal({
                          conversationId,
                          messageId: msg.id,
                          initialFilter: emoji ?? 'all',
                        })
                      }
                    />
                  )}
                </div>
              </article>
            );
          })}
          {!isMsgSearchOpen && eventCards}
        </div>
      </div>

      {/* Thanh trích dẫn Reply phía trên ô nhập */}
      {activeReply && (
        <div className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-xl border-l-4 border-uth-deep bg-uth-mint-soft/80 px-3 py-2 text-xs dark:border-uth-line dark:bg-uth-deeper/80">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-uth-deep dark:text-uth-mint">
              Đang trả lời {activeReply.senderName}
            </p>
            <p className="truncate text-muted-foreground">
              {activeReply.text ||
                (activeReply.attachmentName
                  ? `[Tệp] ${activeReply.attachmentName}`
                  : 'Tin nhắn gốc')}
            </p>
          </div>
          <button
            type="button"
            aria-label="Hủy trả lời"
            title="Hủy trả lời"
            onClick={() => setReplyState(null)}
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-black/10 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {uploadTasks.filter((t) => t.conversationId === conversationId).length > 0 && (
        <div className="mx-3 mb-1.5 space-y-1.5">
          {uploadTasks
            .filter((t) => t.conversationId === conversationId)
            .map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground" title={task.fileName}>
                      Đang tải lên: {task.fileName}
                    </span>
                    <span className="shrink-0 text-muted-foreground">
                      {task.size} · {task.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-uth-deep transition-all duration-150 dark:bg-uth-mint"
                      style={{ width: `${task.progress}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => task.controller.abort()}
                  aria-label={`Hủy tải lên ${task.fileName}`}
                  className="shrink-0 cursor-pointer rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-destructive transition-colors hover:bg-destructive/10"
                >
                  Hủy
                </button>
              </div>
            ))}
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="mx-3 mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          <span>{uploadError}</span>
          <button
            type="button"
            aria-label="Đóng thông báo lỗi"
            onClick={() => setUploadError('')}
            className="cursor-pointer rounded-full p-0.5 hover:bg-destructive/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {isBlocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-3 text-sm">
          <div className="flex min-w-0 items-center gap-2.5 text-muted-foreground">
            <Ban className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span className="truncate">
              Bạn đã chặn <strong className="text-foreground">{conversation.name}</strong>. Không
              thể gửi tin nhắn trong cuộc trò chuyện này.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={onUnblock}
            className="h-8 shrink-0 gap-1.5 bg-uth-deep text-xs font-semibold text-white hover:bg-uth-deeper"
          >
            <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
            Bỏ chặn
          </Button>
        </div>
      ) : (
        <form className="composer" onSubmit={handleSubmit}>
          <AttachmentMenu
            currentImageCount={currentImageCount}
            realtimeMode={Boolean(realtime)}
            onSelectAttachments={appendAttachments}
            onValidationError={setUploadError}
          />
          <div className="field">
            <input
              ref={composerInputRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onPaste={handlePaste}
              placeholder={`Nhập tin nhắn tới ${conversation.name}...`}
              aria-label="Nhập tin nhắn"
            />
            <button type="button" className="icon" title="Emoji" aria-label="Emoji">
              <Icon name="smile" />
            </button>
          </div>
          {draft.trim() || activeAttachments.length > 0 ? (
            <button
              key="send-btn"
              type="submit"
              disabled={sendDisabled}
              className="send send-active disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Gửi tin nhắn"
              title="Gửi tin nhắn"
            >
              <Icon name="send" />
            </button>
          ) : (
            <button
              key="like-btn"
              type="button"
              disabled={sendDisabled}
              className="send send-like disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Gửi nhanh biểu cảm thích"
              title="Gửi 👍"
              onClick={() => {
                const rejected = onSendMessage('👍', undefined, activeReply ?? undefined);
                if (rejected) {
                  setUploadError(rejected);
                  return;
                }
                scrollToLatest();
                setReplyState(null);
              }}
            >
              <span aria-hidden="true">👍</span>
            </button>
          )}
        </form>
      )}

      {/* Khay ảnh & tệp chờ gửi kiểu Zalo nằm ngay bên dưới thanh nhập */}
      {activeAttachments.length > 0 && (
        <div className="border-t border-border bg-card px-4 pb-3 pt-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              {activeAttachments.every((a) => a.kind === 'picture')
                ? `${activeAttachments.length} ảnh`
                : `${activeAttachments.length} tệp đính kèm`}
            </span>
            <button
              type="button"
              onClick={() => {
                setPendingAttachments(null);
                setEditingIndex(null);
              }}
              className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:underline"
            >
              Xoá tất cả
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeAttachments.map((item, index) => (
              <div
                key={`${item.fileName}-${index}`}
                className="group/tile relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-muted/40"
              >
                {item.kind === 'picture' && item.previewUrl ? (
                  <button
                    type="button"
                    onClick={() => setEditingIndex(index)}
                    title="Bấm để cắt hoặc tô màu ảnh"
                    aria-label={`Chỉnh sửa ảnh ${item.fileName}`}
                    className="relative block h-full w-full cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.fileName}
                      className="h-full w-full object-cover"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/45 text-[11px] font-semibold text-white opacity-0 transition-opacity duration-150 group-hover/tile:opacity-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Chỉnh sửa
                    </span>
                  </button>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint">
                      {item.kind === 'video' ? (
                        <Video className="h-4 w-4" aria-hidden="true" />
                      ) : item.kind === 'audio' ? (
                        <Mic className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <FileText className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="w-full truncate text-[10px] font-medium text-foreground">
                      {item.fileName}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  aria-label={`Xóa ${item.fileName}`}
                  title="Xóa"
                  onClick={() => removePendingAttachment(index)}
                  className="absolute right-1 top-1 z-10 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white transition-colors hover:bg-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}

            {currentImageCount < MAX_IMAGES_PER_SEND && (
              <>
                <button
                  type="button"
                  onClick={() => addMoreImagesRef.current?.click()}
                  aria-label="Thêm ảnh khác"
                  title={`Thêm ảnh khác (${currentImageCount}/${MAX_IMAGES_PER_SEND})`}
                  className="flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/35 text-muted-foreground transition-colors hover:border-uth-deep hover:bg-uth-mint-soft/50 hover:text-uth-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:border-uth-mint dark:hover:text-uth-mint"
                >
                  <Plus className="h-6 w-6" aria-hidden="true" />
                </button>
                <input
                  ref={addMoreImagesRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleAddMoreImages}
                />
              </>
            )}
          </div>
        </div>
      )}

      <ImageEditorDialog
        open={Boolean(editingAttachment)}
        attachment={editingAttachment}
        onClose={() => setEditingIndex(null)}
        onSave={(updated) => {
          if (editingIndex !== null) {
            updatePendingAttachment(editingIndex, updated);
          }
        }}
      />

      {activeReactionMessage && (
        <ReactionDetailsDialog
          key={`${conversationId}-${activeReactionMessage.id}`}
          open
          reactions={activeReactionMessage.reactionDetails ?? EMPTY_REACTIONS}
          initialFilter={reactionModal?.initialFilter ?? 'all'}
          onClose={() => setReactionModal(null)}
          onToggleReaction={(emoji) => onToggleReaction(activeReactionMessage.id, emoji)}
        />
      )}

      <ForwardMessageDialog
        open={Boolean(forwardTarget)}
        message={forwardTarget}
        conversations={allConversations}
        onClose={() => setForwardTarget(null)}
        onForward={onForwardMessage}
      />

      {/* Dialog xác nhận Thu hồi / Xóa tin nhắn */}
      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(next) => !next && setConfirmAction(null)}
      >
        <DialogContent className="max-w-md p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === 'recall'
                ? 'Thu hồi tin nhắn với mọi người?'
                : 'Xóa tin nhắn ở phía bạn?'}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === 'recall'
                ? 'Tin nhắn này sẽ được thay bằng thông báo "Tin nhắn đã được thu hồi" đối với tất cả thành viên trong cuộc trò chuyện.'
                : 'Tin nhắn này chỉ bị ẩn khỏi giao diện của riêng bạn. Những người khác trong cuộc trò chuyện vẫn nhìn thấy.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmAction(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!confirmAction) return;
                if (confirmAction.type === 'recall') {
                  onRecallMessage(confirmAction.message.id);
                } else {
                  onDeleteMessageForMe(confirmAction.message.id);
                }
                setConfirmAction(null);
              }}
            >
              {confirmAction?.type === 'recall' ? 'Thu hồi' : 'Xóa với tôi'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(lightboxImage)} onOpenChange={(next) => !next && setLightboxImage(null)}>
        <DialogContent className="max-w-3xl gap-3 overflow-hidden p-4 sm:p-5">
          <DialogHeader>
            <DialogTitle className="truncate text-base">
              {lightboxImage?.fileName ?? 'Xem hình ảnh'}
            </DialogTitle>
            <DialogDescription>
              {lightboxImage?.size ? `Dung lượng: ${lightboxImage.size}` : 'Hình ảnh đính kèm'}
            </DialogDescription>
          </DialogHeader>
          {lightboxImage?.previewUrl && (
            <div className="flex items-center justify-center overflow-hidden rounded-xl bg-black/90 p-2">
              <img
                src={lightboxImage.previewUrl}
                alt={lightboxImage.fileName}
                className="max-h-[72dvh] max-w-full rounded-lg object-contain"
              />
            </div>
          )}
          {lightboxImage?.previewUrl && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(lightboxImage, setUploadError)
                }
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-uth-deep px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-uth-deeper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Tải ảnh xuống
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
