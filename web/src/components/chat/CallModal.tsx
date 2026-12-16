import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Hand,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Pin,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  CURRENT_USER_ID,
  type ConversationItem,
  type MemberItem,
} from '@/data/mockChat';
import { cn } from '@/lib/utils';

export type CallMode = 'audio' | 'video';

export interface CallModalProps {
  open: boolean;
  mode: CallMode;
  conversation: ConversationItem;
  members: MemberItem[];
  currentUserName: string;
  onEndCall: (durationSeconds: number) => void;
}

interface CallParticipant {
  id: string;
  name: string;
  initials: string;
  avatarKind: MemberItem['avatarKind'];
  isSelf: boolean;
  roleLabel: string;
  muted: boolean;
  speaking: boolean;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CallModal({
  open,
  mode,
  conversation,
  members,
  currentUserName,
  onEndCall,
}: CallModalProps) {
  const [status, setStatus] = useState<'calling' | 'connected'>('calling');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(mode === 'video');
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [compactWindow, setCompactWindow] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [cameraNotice, setCameraNotice] = useState('');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const participants = useMemo<CallParticipant[]>(() => {
    const selfInitials = currentUserName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0] ?? '')
      .join('')
      .toUpperCase() || 'NA';

    if (!conversation.isGroup) {
      return [
        {
          id: CURRENT_USER_ID,
          name: `${currentUserName} (Bạn)`,
          initials: selfInitials,
          avatarKind: 'person-teal',
          isSelf: true,
          roleLabel: 'Bạn',
          muted: !micOn,
          speaking: micOn && status === 'connected',
        },
        {
          id: conversation.directUserId ?? conversation.id,
          name: conversation.name,
          initials: conversation.initials ?? 'UT',
          avatarKind: conversation.avatarKind,
          isSelf: false,
          roleLabel: 'Đang tham gia',
          muted: false,
          speaking: status === 'connected',
        },
      ];
    }

    const baseList = members.slice(0, 6);
    const hasSelf = baseList.some((m) => m.userId === CURRENT_USER_ID);
    const list: CallParticipant[] = baseList.map((member, index) => {
      const isSelf = member.userId === CURRENT_USER_ID;
      return {
        id: member.userId,
        name: member.name,
        initials: member.initials,
        avatarKind: member.avatarKind,
        isSelf,
        roleLabel: member.groupRole === 'OWNER' ? 'Chủ nhóm' : member.role,
        muted: isSelf ? !micOn : index % 2 === 1,
        speaking: isSelf ? micOn && status === 'connected' : status === 'connected' && index === 1,
      };
    });

    if (!hasSelf) {
      list.unshift({
        id: CURRENT_USER_ID,
        name: `${currentUserName} (Bạn)`,
        initials: selfInitials,
        avatarKind: 'person-teal',
        isSelf: true,
        roleLabel: 'Bạn',
        muted: !micOn,
        speaking: micOn && status === 'connected',
      });
    }
    return list;
  }, [conversation, members, currentUserName, micOn, status]);

  // Simulate ringing -> connected
  useEffect(() => {
    if (!open) return;
    setStatus('calling');
    setElapsedSeconds(0);
    setCameraOn(mode === 'video');
    setMicOn(true);
    setScreenSharing(false);
    setHandRaised(false);
    setPinnedId(null);
    setCameraNotice('');

    const connectTimer = window.setTimeout(() => {
      setStatus('connected');
    }, 1100);

    return () => window.clearTimeout(connectTimer);
  }, [open, mode, conversation.id]);

  // Live call duration timer
  useEffect(() => {
    if (!open || status !== 'connected') return;
    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [open, status]);

  // Optional local camera preview with graceful fallback
  useEffect(() => {
    function stopTracks() {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    }

    if (!open || !cameraOn) {
      stopTracks();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Trình duyệt không hỗ trợ camera cục bộ — đang hiển thị avatar mẫu.');
      return;
    }

    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraNotice('');
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraNotice('Không thể truy cập camera (chưa cấp quyền hoặc không có thiết bị).');
        }
      });

    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [open, cameraOn]);

  // Escape key closes participant drawer first
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && showParticipants) {
        setShowParticipants(false);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, showParticipants]);

  if (!open) return null;

  function handleHangup() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    onEndCall(elapsedSeconds);
  }

  const orderedParticipants = pinnedId
    ? [
        ...participants.filter((p) => p.id === pinnedId),
        ...participants.filter((p) => p.id !== pinnedId),
      ]
    : participants;

  const gridColsClass =
    orderedParticipants.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : orderedParticipants.length <= 4
        ? 'grid-cols-2'
        : 'grid-cols-2 lg:grid-cols-3';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cuộc gọi ${mode === 'video' ? 'video' : 'thoại'} ${conversation.name}`}
      className={cn(
        'fixed z-50 flex flex-col overflow-hidden bg-[#061f18] text-white shadow-2xl transition-all duration-200',
        compactWindow
          ? 'bottom-5 right-5 h-[420px] w-[360px] rounded-3xl border border-uth-line/35'
          : 'inset-0',
      )}
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-uth-deeper/90 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <AvatarBadge
            kind={conversation.avatarKind}
            initials={conversation.initials}
            avatarUrl={conversation.avatarUrl}
            size="small"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-bold sm:text-base">{conversation.name}</h2>
              <Badge
                variant="outline"
                className="shrink-0 border-uth-line/40 bg-uth-deep/80 px-2 py-0 text-[10px] text-uth-mint"
              >
                {conversation.isGroup ? 'Gọi nhóm · Demo' : 'Gọi 1-1 · Demo'}
              </Badge>
            </div>
            <p className="flex items-center gap-2 text-xs text-uth-mint/85">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  status === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse',
                )}
              />
              <span className="tabular-nums">
                {status === 'connected'
                  ? `${formatDuration(elapsedSeconds)} · ${participants.length} người tham gia`
                  : 'Đang kết nối cuộc gọi...'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCompactWindow((prev) => !prev)}
            title={compactWindow ? 'Mở toàn màn hình' : 'Thu nhỏ cửa sổ gọi'}
            aria-label={compactWindow ? 'Mở toàn màn hình' : 'Thu nhỏ cửa sổ gọi'}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
          >
            {compactWindow ? (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Main Stage + Optional Participants Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-6">
          {cameraNotice && (
            <div className="mx-auto rounded-full border border-uth-line/30 bg-uth-deep/80 px-4 py-1.5 text-xs text-uth-mint">
              {cameraNotice}
            </div>
          )}

          {screenSharing && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-uth-line/40 bg-uth-deep/75 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <MonitorUp className="h-5 w-5 text-uth-line" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-white">Bạn đang chia sẻ màn hình (mô phỏng UI)</p>
                  <p className="text-xs text-uth-mint/80">
                    Thành viên trong {conversation.name} đang xem màn hình của bạn.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setScreenSharing(false)}
                className="cursor-pointer rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                Dừng chia sẻ
              </button>
            </div>
          )}

          <div
            className={cn(
              'grid flex-1 gap-3 sm:gap-4',
              compactWindow ? 'grid-cols-1' : gridColsClass,
            )}
          >
            {orderedParticipants.map((participant) => {
              const isPinned = pinnedId === participant.id;
              return (
                <div
                  key={participant.id}
                  className={cn(
                    'group relative flex min-h-[170px] flex-col items-center justify-center overflow-hidden rounded-3xl border bg-gradient-to-br from-[#0d352a] to-[#08241c] p-4 transition-all',
                    participant.speaking
                      ? 'border-uth-line ring-2 ring-uth-line/50'
                      : 'border-white/10',
                    isPinned && !compactWindow && 'sm:col-span-2 min-h-[280px]',
                  )}
                >
                  {participant.isSelf && cameraOn && !cameraNotice ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-3">
                      <div
                        className={cn(
                          'rounded-full p-1 transition-shadow',
                          participant.speaking && 'ring-4 ring-uth-line/45',
                        )}
                      >
                        <AvatarBadge
                          kind={participant.avatarKind}
                          initials={participant.initials}
                          size="large"
                        />
                      </div>
                      <span className="text-xs text-uth-mint/75">{participant.roleLabel}</span>
                    </div>
                  )}

                  {/* Top-right pin & hand badge */}
                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    {participant.isSelf && handRaised && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-semibold text-neutral-950 shadow">
                        <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                        Đang giơ tay
                      </span>
                    )}
                    {!compactWindow && (
                      <button
                        type="button"
                        onClick={() =>
                          setPinnedId((prev) => (prev === participant.id ? null : participant.id))
                        }
                        title={isPinned ? 'Bỏ ghim khung hình' : 'Ghim khung hình'}
                        aria-label={isPinned ? 'Bỏ ghim khung hình' : `Ghim ${participant.name}`}
                        className={cn(
                          'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-opacity hover:bg-black/70',
                          isPinned ? 'opacity-100 text-uth-line' : 'opacity-0 group-hover:opacity-100',
                        )}
                      >
                        <Pin className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* Bottom-left name & mic badge */}
                  <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                    {participant.muted ? (
                      <MicOff className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-uth-line" aria-hidden="true" />
                    )}
                    <span className="max-w-[160px] truncate">{participant.name}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Participants Side Drawer */}
        {showParticipants && !compactWindow && (
          <aside
            aria-label="Thành viên trong cuộc gọi"
            className="w-72 shrink-0 border-l border-white/10 bg-[#08261d] p-4 overflow-y-auto"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Thành viên ({participants.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowParticipants(false)}
                className="cursor-pointer text-xs text-uth-mint hover:underline"
              >
                Ẩn
              </button>
            </div>
            <ul className="space-y-2">
              {participants.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl bg-white/5 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarBadge kind={p.avatarKind} initials={p.initials} size="tiny" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{p.name}</p>
                      <p className="truncate text-[11px] text-uth-mint/70">{p.roleLabel}</p>
                    </div>
                  </div>
                  {p.muted ? (
                    <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                  ) : (
                    <Mic className="h-3.5 w-3.5 shrink-0 text-uth-line" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

      {/* Bottom Floating Controls */}
      <footer className="flex items-center justify-center border-t border-white/10 bg-uth-deeper/95 px-4 py-3.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setMicOn((prev) => !prev)}
            aria-label={micOn ? 'Tắt micro' : 'Bật micro'}
            title={micOn ? 'Tắt micro' : 'Bật micro'}
            className={cn(
              'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
              micOn
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/50 hover:bg-rose-500/35',
            )}
          >
            {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setCameraOn((prev) => !prev)}
            aria-label={cameraOn ? 'Tắt camera' : 'Bật camera'}
            title={cameraOn ? 'Tắt camera' : 'Bật camera'}
            className={cn(
              'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
              cameraOn
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-400/50 hover:bg-rose-500/35',
            )}
          >
            {cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>

          {!compactWindow && (
            <>
              <button
                type="button"
                onClick={() => setScreenSharing((prev) => !prev)}
                aria-label={screenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
                title={screenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
                className={cn(
                  'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                  screenSharing
                    ? 'bg-uth-mint text-uth-deeper'
                    : 'bg-white/15 text-white hover:bg-white/25',
                )}
              >
                {screenSharing ? (
                  <MonitorOff className="h-5 w-5" />
                ) : (
                  <MonitorUp className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHandRaised((prev) => !prev)}
                aria-label={handRaised ? 'Hạ tay xuống' : 'Giơ tay phát biểu'}
                title={handRaised ? 'Hạ tay xuống' : 'Giơ tay phát biểu'}
                className={cn(
                  'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                  handRaised
                    ? 'bg-amber-400 text-neutral-950'
                    : 'bg-white/15 text-white hover:bg-white/25',
                )}
              >
                <Hand className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setShowParticipants((prev) => !prev)}
                aria-label="Danh sách thành viên"
                title="Danh sách thành viên"
                className={cn(
                  'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                  showParticipants
                    ? 'bg-uth-mint text-uth-deeper'
                    : 'bg-white/15 text-white hover:bg-white/25',
                )}
              >
                <Users className="h-5 w-5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setConfirmLeaveOpen(true)}
            aria-label="Kết thúc cuộc gọi"
            title="Kết thúc cuộc gọi"
            className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-5 text-sm font-semibold text-white shadow-lg transition-all hover:bg-rose-700 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
          >
            <PhoneOff className="h-5 w-5" aria-hidden="true" />
            {!compactWindow && <span>Rời cuộc gọi</span>}
          </button>
        </div>
      </footer>

      {/* Hộp thoại xác nhận trước khi rời cuộc gọi / họp nhóm */}
      <Dialog open={confirmLeaveOpen} onOpenChange={setConfirmLeaveOpen}>
        <DialogContent className="z-[60] max-w-md p-5 sm:p-6">
          <DialogHeader>
            <DialogTitle>
              {conversation.isGroup ? 'Rời khỏi cuộc họp nhóm?' : 'Kết thúc cuộc gọi?'}
            </DialogTitle>
            <DialogDescription>
              Bạn có chắc chắn muốn rời khỏi cuộc gọi với{' '}
              <strong className="text-foreground">{conversation.name}</strong> không?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              onClick={() => setConfirmLeaveOpen(false)}
            >
              Ở lại
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setConfirmLeaveOpen(false);
                handleHangup();
              }}
            >
              {conversation.isGroup ? 'Rời cuộc họp' : 'Kết thúc cuộc gọi'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
