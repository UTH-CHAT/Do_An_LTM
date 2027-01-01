import { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  LogOut,
  Mic,
  Play,
  ShieldOff,
  Trash2,
  TriangleAlert,
  Video,
} from 'lucide-react';
import {
  CURRENT_USER_ID,
  type ChatMessage,
  type ConversationItem,
  type MemberItem,
  type SharedFileItem,
} from '@/data/mockChat';
import { useAbortSignal } from '@/hooks/useAbortSignal';
import { getSentAttachmentIds, useSharedFiles } from '@/hooks/useSharedFiles';
import { saveFileWithPicker } from '@/lib/download';
import { cn } from '@/lib/utils';
import { attachmentKindFromMeta, downloadAttachment } from '@/services/attachments';
import { toServerId } from '@/services/conversations';
import { formatBytes } from '@/services/files';
import { SessionEndedError } from '@/services/session';
import { GroupDialogContent } from '@/components/chat/GroupDialogContent';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import type { GroupManageTab } from './AddMemberModal';
import { AvatarBadge } from './AvatarBadge';
import { AttachmentImage } from './files/AttachmentImage';
import { formatDate } from './files/fileDates';
import { Icon } from './Icons';

type SharedTab = 'media' | 'files' | 'links';

interface ExtractedLink {
  id: string;
  url: string;
  host: string;
  sender: string;
  time: string;
}

const imageFallback = (
  <span className="absolute inset-0 grid place-items-center text-muted-foreground">
    <ImageIcon className="h-5 w-5" aria-hidden="true" />
  </span>
);

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;

interface GroupDetailsProps {
  /** Có giá trị khi đây là phòng thật: tệp lấy từ backend thay cho `files`. */
  realtimeAccountId?: string | null;
  conversation: ConversationItem;
  messages: ChatMessage[];
  members: MemberItem[];
  files: SharedFileItem[];
  canManageGroup: boolean;
  canAddMembers?: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onOpenGroupManager: (tab: GroupManageTab) => void;
  onCopyInvite: () => Promise<{ url: string; copied: boolean } | null>;
  onOpenSettings: () => void;
  onToggleBlock: () => void;
  onDeleteConversation: () => void;
  onTransferOwnership: (memberId: string) => boolean;
  onLeaveGroup: () => boolean;
  onDissolveGroup: () => boolean;
}

type ConfirmAction = 'block' | 'delete' | 'leave' | 'dissolve' | 'transfer-required';

export function GroupDetails({
  realtimeAccountId = null,
  conversation,
  messages,
  members,
  files: localFiles,
  canManageGroup,
  canAddMembers = canManageGroup,
  isBlocked,
  onClose,
  onOpenGroupManager,
  onCopyInvite,
  onOpenSettings,
  onToggleBlock,
  onDeleteConversation,
  onTransferOwnership,
  onLeaveGroup,
  onDissolveGroup,
}: GroupDetailsProps) {
  const memberCount = conversation.isGroup ? members.length : 2;
  const currentMember = members.find((member) => member.userId === CURRENT_USER_ID);
  const transferCandidates = members.filter((member) => member.groupRole === 'MEMBER');
  const [view, setView] = useState<'overview' | 'shared'>('overview');
  const [sharedTab, setSharedTab] = useState<SharedTab>('media');
  const [previewItem, setPreviewItem] = useState<SharedFileItem | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmAction | null>(null);
  const [actionError, setActionError] = useState('');
  const [transferOpen, setTransferOpen] = useState(false);
  const [memberToTransfer, setMemberToTransfer] = useState<string | null>(null);
  const [transferError, setTransferError] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [manualInviteUrl, setManualInviteUrl] = useState('');

  const [downloadError, setDownloadError] = useState<string | null>(null);

  const getSignal = useAbortSignal();
  const sentAttachmentIds = useMemo(() => getSentAttachmentIds(messages), [messages]);
  const remote = useSharedFiles({
    accountId: realtimeAccountId,
    conversationId: toServerId(conversation.id),
    sentAttachmentIds,
  });
  const files = useMemo<SharedFileItem[]>(() => {
    if (!realtimeAccountId) return localFiles;
    return (remote.files ?? []).map((file) => ({
      id: file.id,
      attachmentId: file.id,
      kind: attachmentKindFromMeta(file.name, file.mimeType),
      fileName: file.name,
      meta: [
        formatBytes(file.size),
        file.uploaderId === realtimeAccountId ? 'Bạn' : file.uploaderName,
        formatDate(file.sentAt),
      ].join(' · '),
    }));
  }, [localFiles, realtimeAccountId, remote.files]);
  const filesPending = Boolean(realtimeAccountId) && !remote.files;

  const downloadItem = useCallback((item: SharedFileItem) => {
    if (!item.attachmentId) {
      void saveFileWithPicker(item.fileName, item.downloadUrl, item.meta);
      return;
    }
    setDownloadError(null);
    downloadAttachment(item.attachmentId, item.fileName, item.meta).catch((error: unknown) => {
      if (error instanceof SessionEndedError) return;
      setDownloadError(`Không tải xuống được "${item.fileName}". Vui lòng thử lại.`);
    });
  }, []);

  const mediaItems = useMemo(
    () => files.filter((file) => file.kind === 'picture' || file.kind === 'video'),
    [files],
  );

  const documentItems = useMemo(
    () => files.filter((file) => file.kind !== 'picture' && file.kind !== 'video'),
    [files],
  );

  const sharedLinks = useMemo<ExtractedLink[]>(() => {
    const result: ExtractedLink[] = [];
    const seen = new Set<string>();

    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const msg = messages[i];
      if (msg.recalled || msg.groupEvent || msg.deletedForUserIds?.includes(CURRENT_USER_ID)) {
        continue;
      }
      const matches = msg.text.match(URL_REGEX);
      if (!matches) continue;
      for (const rawUrl of matches) {
        const cleaned = rawUrl.replace(/[.,;!?)]+$/, '');
        const key = `${msg.id}-${cleaned}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let host = cleaned;
        try {
          host = new URL(cleaned).hostname;
        } catch {
          // Keep raw string
        }
        result.push({
          id: key,
          url: cleaned,
          host,
          sender: msg.mine ? 'Bạn' : msg.senderName ?? conversation.name,
          time: msg.time,
        });
      }
    }
    return result;
  }, [messages, conversation.name]);

  const totalSharedCount = mediaItems.length + documentItems.length + sharedLinks.length;

  async function copyInvite() {
    setCopying(true);
    setCopyStatus('');
    setManualInviteUrl('');
    const result = await onCopyInvite();
    if (!result) {
      setCopyStatus('Không thể tạo link mời. Vui lòng thử lại.');
    } else if (result.copied) {
      setCopyStatus('Đã sao chép link mời.');
    } else {
      setManualInviteUrl(result.url);
      setCopyStatus('Hãy chọn và sao chép link mời bên dưới.');
    }
    setCopying(false);
  }

  function openConfirm(action: ConfirmAction) {
    setActionError('');
    setConfirmDialog(action);
  }

  function openTransferDialog() {
    setMemberToTransfer(null);
    setTransferError('');
    setTransferOpen(true);
  }

  function handleConfirmAction() {
    const action = confirmDialog;
    if (!action) return;
    if (action === 'block') {
      setConfirmDialog(null);
      onToggleBlock();
      return;
    }
    if (action === 'delete') {
      setConfirmDialog(null);
      onDeleteConversation();
      return;
    }
    if (action === 'transfer-required') {
      setConfirmDialog(null);
      openTransferDialog();
      return;
    }
    if (action === 'leave') {
      if (onLeaveGroup()) setConfirmDialog(null);
      else setActionError('Không thể rời nhóm. Vui lòng thử lại.');
      return;
    }
    if (action === 'dissolve') {
      if (onDissolveGroup()) setConfirmDialog(null);
      else setActionError('Không thể giải tán nhóm. Vui lòng thử lại.');
    }
  }

  function handleConfirmTransfer() {
    if (!memberToTransfer) return;
    if (onTransferOwnership(memberToTransfer)) {
      setTransferOpen(false);
      setMemberToTransfer(null);
      setTransferError('');
    } else {
      setTransferError('Không thể chuyển quyền chủ nhóm. Vui lòng thử lại.');
    }
  }

  if (view === 'shared') {
    return (
      <aside className="details flex flex-col" aria-label="Kho lưu trữ tệp đã chia sẻ">
        <div className="detailhead">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="icon cursor-pointer"
              title="Quay lại thông tin nhóm"
              aria-label="Quay lại thông tin nhóm"
              onClick={() => setView('overview')}
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <h2>Kho lưu trữ</h2>
          </div>
          <button
            type="button"
            className="icon cursor-pointer"
            title="Đóng thông tin"
            aria-label="Đóng thông tin"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Phân loại nội dung đã chia sẻ"
          className="grid grid-cols-3 gap-1 border-b border-border px-3 py-2.5"
        >
          {(
            [
              { id: 'media', label: `Ảnh/Video`, count: mediaItems.length },
              { id: 'files', label: `File`, count: documentItems.length },
              { id: 'links', label: `Link`, count: sharedLinks.length },
            ] as const
          ).map((tab) => {
            const active = sharedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSharedTab(tab.id)}
                className={cn(
                  'cursor-pointer rounded-xl px-2 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                  active
                    ? 'bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {tab.label} {(tab.id === 'links' || !filesPending) && `(${tab.count})`}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5">
          {downloadError && (
            <p role="alert" className="mb-3 text-xs text-destructive">{downloadError}</p>
          )}
          {sharedTab !== 'links' && remote.error && (
            <div role="alert" className="mb-3 text-xs text-destructive">
              {remote.error}{' '}
              <button type="button" onClick={remote.retry} className="cursor-pointer font-semibold underline">
                Thử lại
              </button>
            </div>
          )}
          {sharedTab !== 'links' && filesPending && !remote.error && (
            <p role="status" className="py-12 text-center text-xs text-muted-foreground">Đang tải danh sách tệp…</p>
          )}
          {sharedTab === 'media' && !filesPending && (
            mediaItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
                <ImageIcon className="mb-2 h-8 w-8 opacity-45" aria-hidden="true" />
                Chưa có ảnh hoặc video nào được chia sẻ.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {mediaItems.map((item) => (
                  <div
                    key={item.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted/50"
                  >
                    {item.kind === 'picture' && (item.downloadUrl || item.attachmentId) ? (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        title={item.fileName}
                        aria-label={`Xem ảnh ${item.fileName}`}
                        className="block h-full w-full cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                      >
                        {item.attachmentId ? (
                          <AttachmentImage
                            attachmentId={item.attachmentId}
                            getSignal={getSignal}
                            alt={item.fileName}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                            fallback={imageFallback}
                          />
                        ) : (
                          <img
                            src={item.downloadUrl}
                            alt={item.fileName}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        )}
                      </button>
                    ) : item.kind === 'video' && item.downloadUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        title={item.fileName}
                        aria-label={`Xem video ${item.fileName}`}
                        className="relative block h-full w-full cursor-pointer overflow-hidden bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
                      >
                        <video
                          src={item.downloadUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white shadow">
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          </span>
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          downloadItem(item);
                        }}
                        title={`Tải ${item.fileName}`}
                        className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 p-2 text-center text-uth-deep hover:bg-uth-mint-soft/70 dark:text-uth-mint"
                      >
                        {item.kind === 'video' ? (
                          <Film className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-5 w-5" aria-hidden="true" />
                        )}
                        <span className="w-full truncate text-[10px] font-medium text-foreground">
                          {item.fileName}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      title="Tải xuống"
                      aria-label={`Tải ${item.fileName}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        downloadItem(item);
                      }}
                      className="absolute bottom-1 right-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {sharedTab === 'files' && !filesPending && (
            documentItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
                <FileText className="mb-2 h-8 w-8 opacity-45" aria-hidden="true" />
                Chưa có tệp tài liệu nào được chia sẻ.
              </div>
            ) : (
              <div className="space-y-2">
                {documentItems.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-background/60 p-2.5"
                  >
                    <span className={`filetype shrink-0 ${file.kind}`}>
                      {file.kind === 'word' ? (
                        'W'
                      ) : file.kind === 'pdf' ? (
                        'PDF'
                      ) : file.kind === 'video' ? (
                        <Video size={16} aria-hidden="true" />
                      ) : file.kind === 'audio' ? (
                        <Mic size={16} aria-hidden="true" />
                      ) : (
                        <FileText size={16} aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground" title={file.fileName}>
                        {file.fileName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">{file.meta}</p>
                    </div>
                    <button
                      type="button"
                      title="Tải tệp xuống"
                      aria-label={`Tải ${file.fileName}`}
                      onClick={() => {
                        downloadItem(file);
                      }}
                      className="icon shrink-0 cursor-pointer text-muted-foreground hover:text-uth-deep dark:hover:text-uth-mint"
                    >
                      <Download size={16} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {sharedTab === 'links' && (
            sharedLinks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-muted-foreground">
                <Link2 className="mb-2 h-8 w-8 opacity-45" aria-hidden="true" />
                Chưa có đường dẫn (link) nào được chia sẻ trong hội thoại này.
              </div>
            ) : (
              <div className="space-y-2">
                {sharedLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-background/60 p-2.5 transition-colors hover:border-uth-line hover:bg-uth-mint-soft/50 dark:hover:bg-uth-deeper/50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-uth-mint-soft text-uth-deep dark:bg-uth-deeper dark:text-uth-mint">
                      <Link2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-foreground">
                        {link.host}
                      </span>
                      <span className="block truncate text-[11px] text-uth-deep dark:text-uth-mint">
                        {link.url}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">
                        {link.sender} · {link.time}
                      </span>
                    </span>
                    <ExternalLink className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )
          )}
        </div>

        <Dialog open={Boolean(previewItem)} onOpenChange={(next) => !next && setPreviewItem(null)}>
          <DialogContent className="max-w-3xl gap-3 overflow-hidden p-4 sm:p-5">
            <DialogHeader>
              <DialogTitle className="truncate text-base">
                {previewItem?.fileName ?? 'Xem phương tiện'}
              </DialogTitle>
              <DialogDescription>{previewItem?.meta ?? ''}</DialogDescription>
            </DialogHeader>
            {(previewItem?.downloadUrl || previewItem?.attachmentId) && (
              <div className="flex items-center justify-center overflow-hidden rounded-xl bg-black/90 p-2">
                {previewItem.kind === 'video' ? (
                  <video
                    src={previewItem.downloadUrl}
                    controls
                    autoPlay
                    className="max-h-[72dvh] max-w-full rounded-lg"
                  />
                ) : previewItem.attachmentId ? (
                  <AttachmentImage
                    key={previewItem.attachmentId}
                    attachmentId={previewItem.attachmentId}
                    getSignal={getSignal}
                    alt={previewItem.fileName}
                    className="max-h-[72dvh] max-w-full rounded-lg object-contain"
                    fallback={<span className="block p-10 text-sm text-white">Chưa có ảnh xem trước.</span>}
                  />
                ) : (
                  <img
                    src={previewItem.downloadUrl}
                    alt={previewItem.fileName}
                    className="max-h-[72dvh] max-w-full rounded-lg object-contain"
                  />
                )}
              </div>
            )}
            {previewItem && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => downloadItem(previewItem)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-uth-deep px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-uth-deeper"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {previewItem.kind === 'video' ? 'Tải video xuống' : 'Tải ảnh xuống'}
                </button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </aside>
    );
  }

  return (
    <aside className="details" aria-label={conversation.isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}>
      <div className="detailhead">
        <h2>{conversation.isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}</h2>
        <button
          type="button"
          className="icon cursor-pointer"
          title="Đóng thông tin"
          aria-label="Đóng thông tin"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="profile">
        <AvatarBadge
          kind={conversation.avatarKind}
          initials={conversation.initials}
          avatarUrl={conversation.avatarUrl}
          size="large"
        />
        <strong>{conversation.name}</strong>
        <small className="block">
          {conversation.isGroup
            ? `Nhóm · ${memberCount} thành viên`
            : 'Cuộc trò chuyện cá nhân 1-1'}
        </small>
        {conversation.isGroup && currentMember && (
          <small className="block">
            Vai trò của bạn: {currentMember.groupRole === 'OWNER' ? 'Chủ nhóm' : 'Thành viên'}
          </small>
        )}
      </div>

      {conversation.isGroup && (
        <div className="description">
          <span>{conversation.description || 'Chưa có mô tả nhóm.'}</span>
          {canManageGroup && (
            <button
              type="button"
              className="icon cursor-pointer"
              title="Chỉnh sửa tên, mô tả & ảnh nhóm"
              aria-label="Chỉnh sửa thông tin nhóm"
              onClick={() => onOpenGroupManager('edit')}
            >
              <Icon name="edit" size={18} />
            </button>
          )}
        </div>
      )}

      <div className="section">
        {conversation.isGroup && (
          <button
            type="button"
            className="detailrow cursor-pointer"
            onClick={() => onOpenGroupManager('members')}
          >
            <Icon name="groups" />
            <span>Thành viên ({memberCount})</span>
            <Icon name="chevronRight" />
          </button>
        )}
        {canAddMembers && (
          <button
            type="button"
            className="detailrow cursor-pointer"
            onClick={() => onOpenGroupManager('add')}
          >
            <Icon name="contacts" />
            <span>Thêm thành viên</span>
            <Icon name="chevronRight" />
          </button>
        )}
        {canManageGroup && (
          <>
            {conversation.isGroup && memberCount > 1 && (
              <button
                type="button"
                className="detailrow cursor-pointer"
                onClick={openTransferDialog}
              >
                <Crown size={20} aria-hidden="true" />
                <span>Chuyển quyền chủ nhóm</span>
                <Icon name="chevronRight" />
              </button>
            )}
            <button
              type="button"
              className="detailrow cursor-pointer"
              disabled={copying}
              onClick={copyInvite}
            >
              <Link2 size={20} aria-hidden="true" />
              <span>Sao chép link mời nhóm</span>
              <Icon name="chevronRight" />
            </button>
            {copyStatus && (
              <p className="my-2 text-xs text-uth-deep dark:text-uth-mint" role="status">{copyStatus}</p>
            )}
            {manualInviteUrl && (
              <Input
                readOnly
                value={manualInviteUrl}
                aria-label="Link mời nhóm"
                onFocus={(event) => event.currentTarget.select()}
                className="my-2"
              />
            )}
          </>
        )}
        <button
          type="button"
          className="detailrow cursor-pointer"
          onClick={() => setView('shared')}
        >
          <Icon name="file" />
          <span>Tệp đã chia sẻ{!filesPending && ` (${totalSharedCount})`}</span>
          <Icon name="chevronRight" />
        </button>
        <button
          type="button"
          className="detailrow detailrow-settings cursor-pointer"
          onClick={onOpenSettings}
        >
          <Icon name="settings" />
          <span>Cài đặt giao diện</span>
          <Icon name="chevronRight" />
        </button>

        <div className="my-2 h-px bg-border/70" />

        {conversation.isGroup && (
          <button
            type="button"
            className="detailrow detailrow-warn cursor-pointer"
            onClick={() => openConfirm(!canManageGroup || memberCount <= 1 ? 'leave' : 'transfer-required')}
          >
            <LogOut size={20} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span className="text-amber-700 dark:text-amber-400">Rời nhóm</span>
            <Icon name="chevronRight" />
          </button>
        )}

        {conversation.isGroup && canManageGroup && (
          <button
            type="button"
            className="detailrow detailrow-danger cursor-pointer"
            onClick={() => openConfirm('dissolve')}
          >
            <TriangleAlert size={20} className="text-destructive" aria-hidden="true" />
            <span className="text-destructive">Giải tán nhóm</span>
            <Icon name="chevronRight" />
          </button>
        )}

        {!conversation.isGroup && (
          <button
            type="button"
            className={cn(
              'detailrow cursor-pointer',
              !isBlocked && 'detailrow-warn',
            )}
            onClick={() => {
              if (isBlocked) {
                onToggleBlock();
              } else {
                setConfirmDialog('block');
              }
            }}
          >
            {isBlocked ? (
              <ShieldOff size={20} className="text-uth-deep dark:text-uth-mint" aria-hidden="true" />
            ) : (
              <Ban size={20} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span className={isBlocked ? 'text-uth-deep dark:text-uth-mint' : 'text-amber-700 dark:text-amber-400'}>
              {isBlocked ? 'Bỏ chặn người dùng' : 'Chặn người dùng'}
            </span>
          </button>
        )}

        <button
          type="button"
          className="detailrow detailrow-danger cursor-pointer"
          onClick={() => openConfirm('delete')}
        >
          <Trash2 size={20} className="text-destructive" aria-hidden="true" />
          <span className="text-destructive">
            {conversation.isGroup ? 'Xóa đoạn chat khỏi danh sách' : 'Xóa đoạn chat'}
          </span>
        </button>
      </div>

      {/* Dialog xác nhận Chặn, Xóa đoạn chat, Rời nhóm hoặc Giải tán nhóm */}
      <Dialog
        open={confirmDialog !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDialog(null);
            setActionError('');
          }
        }}
      >
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {confirmDialog === 'block' && `Chặn ${conversation.name}?`}
              {confirmDialog === 'delete' && (
                conversation.isGroup
                  ? `Xóa đoạn chat với ${conversation.name} khỏi danh sách?`
                  : `Xóa đoạn chat với ${conversation.name}?`
              )}
              {confirmDialog === 'leave' && `Rời nhóm ${conversation.name}?`}
              {confirmDialog === 'dissolve' && `Giải tán nhóm ${conversation.name}?`}
              {confirmDialog === 'transfer-required' && 'Chuyển quyền chủ nhóm trước khi rời'}
            </DialogTitle>
            <DialogDescription>
              {confirmDialog === 'block'
                && 'Bạn và người này sẽ không thể gửi tin nhắn hoặc gọi điện cho nhau cho đến khi bạn bỏ chặn.'}
              {confirmDialog === 'delete'
                && (conversation.isGroup
                  ? 'Đoạn chat và lịch sử hiển thị trên thiết bị của bạn sẽ bị xóa khỏi danh sách. Bạn vẫn là thành viên của nhóm — thao tác này không rời hay giải tán nhóm.'
                  : 'Toàn bộ lịch sử tin nhắn và tệp trong đoạn chat này sẽ bị xóa khỏi danh sách của bạn.')}
              {confirmDialog === 'leave'
                && (canManageGroup
                  ? 'Bạn là thành viên cuối cùng của nhóm. Rời nhóm sẽ giải tán nhóm này và không thể khôi phục.'
                  : 'Bạn sẽ không còn nhận tin nhắn, tệp và thông báo từ nhóm này. Nhóm vẫn tiếp tục hoạt động với các thành viên còn lại.')}
              {confirmDialog === 'dissolve'
                && 'Nhóm sẽ bị giải tán cho tất cả thành viên, không thể nhận tin nhắn mới và không thể khôi phục.'}
              {confirmDialog === 'transfer-required'
                && 'Nhóm còn thành viên khác. Chủ nhóm cần chuyển quyền chủ nhóm cho một thành viên khác trước khi rời nhóm.'}
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p role="alert" className="text-sm text-destructive">{actionError}</p>
          )}
          <DialogFooter className="mt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmDialog(null);
                setActionError('');
              }}
            >
              Hủy
            </Button>
            <Button
              type="button"
              onClick={handleConfirmAction}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {confirmDialog === 'block' && 'Xác nhận chặn'}
              {confirmDialog === 'delete' && 'Xóa đoạn chat'}
              {confirmDialog === 'leave' && (canManageGroup ? 'Rời và giải tán nhóm' : 'Rời nhóm')}
              {confirmDialog === 'dissolve' && 'Giải tán nhóm'}
              {confirmDialog === 'transfer-required' && 'Chuyển quyền chủ nhóm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={transferOpen}
        onOpenChange={(open) => {
          if (!open) {
            setTransferOpen(false);
            setMemberToTransfer(null);
            setTransferError('');
          }
        }}
      >
        <GroupDialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Chuyển quyền chủ nhóm</DialogTitle>
            <DialogDescription>
              Chọn một thành viên để trở thành chủ nhóm mới của {conversation.name}. Sau khi chuyển, bạn sẽ trở thành thành viên thường.
            </DialogDescription>
          </DialogHeader>
          {transferCandidates.length === 0 ? (
            <p className="rounded-xl border border-border py-8 text-center text-sm text-muted-foreground">
              Nhóm chưa có thành viên nào khác để nhận quyền chủ nhóm.
            </p>
          ) : (
            <div className="space-y-1 rounded-xl border border-border p-1.5">
              {transferCandidates.map((member) => {
                const selected = memberToTransfer === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setMemberToTransfer(member.id);
                      setTransferError('');
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-uth-mint-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line dark:hover:bg-uth-deeper/50',
                      selected && 'bg-uth-mint-soft dark:bg-uth-deeper/70',
                    )}
                  >
                    <AvatarBadge kind={member.avatarKind} initials={member.initials} size="tiny" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{member.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        MEMBER{member.department ? ` · ${member.department}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                        selected ? 'border-uth-deep bg-uth-deep text-white' : 'border-input bg-background',
                      )}
                    >
                      {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {transferError && (
            <p role="alert" className="text-sm text-destructive">{transferError}</p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTransferOpen(false);
                setMemberToTransfer(null);
                setTransferError('');
              }}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={!memberToTransfer}
              onClick={handleConfirmTransfer}
            >
              Chuyển quyền
            </Button>
          </DialogFooter>
        </GroupDialogContent>
      </Dialog>
    </aside>
  );
}
