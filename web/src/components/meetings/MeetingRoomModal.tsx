import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Aperture,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Crown,
  Hand,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  Pin,
  Send,
  ShieldAlert,
  Smile,
  Unlock,
  UserPlus,
  Users,
  Video,
  VideoOff,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildMeetingLink,
  MEETING_ROOM_AUTO_REPLIES,
  type JoinPolicy,
  type MeetingItem,
} from '@/data/meetings';
import { CURRENT_USER_ID } from '@/data/mockChat';
import { cn } from '@/lib/utils';
import { AvatarBadge } from '../AvatarBadge';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { UthMeetLogo } from './UthMeetLogo';

interface RoomChatMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  isSelf: boolean;
}

interface FloatingReaction {
  id: number;
  emoji: string;
  leftPct: number;
}

const ROOM_REACTION_EMOJIS = ['👏', '🔥', '❤️', '😂', '✋'] as const;

interface MeetingRoomModalProps {
  meeting: MeetingItem;
  initialMicOn: boolean;
  initialCameraOn: boolean;
  initialBlurBackground?: boolean;
  onLeave: () => void;
  onEndMeetingForAll: (meetingId: string, durationText: string) => void;
  onUpdateJoinPolicy: (meetingId: string, policy: JoinPolicy) => void;
  onApproveAttendee: (meetingId: string, attendeeId: string) => void;
  onRejectAttendee: (meetingId: string, attendeeId: string) => void;
  onSimulateJoinRequest: (meetingId: string) => void;
  onCopyLink: (link: string) => void;
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function VoiceWaveIndicator({
  level,
  speaking,
  className,
}: {
  level: number;
  speaking: boolean;
  className?: string;
}) {
  const clamped = Math.min(1, Math.max(0, level));
  const sideScale = speaking ? 0.35 + clamped * 0.65 : 0.22;
  const midScale = speaking ? 0.45 + clamped * 0.55 : 0.22;

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex h-5 w-5 items-center justify-center gap-[2px] rounded-full',
        speaking ? 'bg-emerald-500 text-white' : 'bg-white/15 text-emerald-200',
        className,
      )}
    >
      <span
        className="w-[2.5px] rounded-full bg-current transition-transform duration-75 motion-reduce:transition-none"
        style={{ height: '12px', transform: `scaleY(${sideScale.toFixed(2)})` }}
      />
      <span
        className="w-[2.5px] rounded-full bg-current transition-transform duration-75 motion-reduce:transition-none"
        style={{ height: '12px', transform: `scaleY(${midScale.toFixed(2)})` }}
      />
      <span
        className="w-[2.5px] rounded-full bg-current transition-transform duration-75 motion-reduce:transition-none"
        style={{ height: '12px', transform: `scaleY(${(sideScale * 0.92).toFixed(2)})` }}
      />
    </span>
  );
}

export function MeetingRoomModal({
  meeting,
  initialMicOn,
  initialCameraOn,
  initialBlurBackground = false,
  onLeave,
  onEndMeetingForAll,
  onUpdateJoinPolicy,
  onApproveAttendee,
  onRejectAttendee,
  onSimulateJoinRequest,
  onCopyLink,
}: MeetingRoomModalProps) {
  const [micOn, setMicOn] = useState(initialMicOn);
  const [cameraOn, setCameraOn] = useState(initialCameraOn);
  const [blurBackground, setBlurBackground] = useState(initialBlurBackground);
  const [screenMode, setScreenMode] = useState<'none' | 'real' | 'demo'>('none');
  const [handRaised, setHandRaised] = useState(false);
  const [compact, setCompact] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 900 : true),
  );
  const [drawerTab, setDrawerTab] = useState<'chat' | 'people'>('chat');
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [simulatedSpeakerIdx, setSimulatedSpeakerIdx] = useState(1);
  const [copied, setCopied] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Room Chat state
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([
    {
      id: 'rc-1',
      sender: 'Nguyễn Thị Mai',
      text: 'Chào cả nhóm, mình đã sẵn sàng phần trình bày giao diện UTH Meet rồi nhé!',
      time: 'Vừa xong',
      isSelf: false,
    },
  ]);
  const replyCursorRef = useRef(0);
  const replyTimersRef = useRef<number[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const screenSharing = screenMode !== 'none';

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const isHost = meeting.hostUserId === CURRENT_USER_ID;
  const link = buildMeetingLink(meeting.code);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    const speakerTimer = window.setInterval(() => {
      setSimulatedSpeakerIdx((prev) => prev + 1);
    }, 3400);
    const timersRef = replyTimersRef;
    return () => {
      window.clearInterval(timer);
      window.clearInterval(speakerTimer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  // Microphone voice-activity detection (Google Meet speaking indicator)
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let micStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    const cleanup = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (micStream) {
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    };

    if (!micOn) {
      cleanup();
      setAudioLevel(0);
      setIsSpeaking(false);
      setMicError(null);
      return () => cleanup();
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Trình duyệt không hỗ trợ truy cập micro trực tiếp.');
      return () => cleanup();
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStream = stream;
        setMicError(null);

        const AudioContextCtor = window.AudioContext;
        if (!AudioContextCtor) return;

        audioCtx = new AudioContextCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.55;
        source.connect(analyser);

        const buffer = new Uint8Array(analyser.fftSize);
        let lastEmit = 0;
        let lastSpokeAt = 0;

        const tick = (timestamp: number) => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(buffer);

          let sumSq = 0;
          for (let i = 0; i < buffer.length; i += 1) {
            const norm = (buffer[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          const speakingNow = rms > 0.022;
          if (speakingNow) {
            lastSpokeAt = timestamp;
          }
          const active = speakingNow || timestamp - lastSpokeAt < 260;
          const normalizedLevel = active ? Math.min(1, rms * 6.5) : 0;

          if (timestamp - lastEmit >= 50) {
            lastEmit = timestamp;
            setIsSpeaking(active);
            setAudioLevel(normalizedLevel);
          }

          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!cancelled) {
          setMicError('Không thể truy cập micro (chưa cấp quyền hoặc không tìm thấy micro).');
          setIsSpeaking(false);
          setAudioLevel(0);
        }
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [micOn]);

  // Attach active screen share stream to video element & clean up on unmount
  useEffect(() => {
    if (screenMode === 'real' && screenVideoRef.current && screenStreamRef.current) {
      screenVideoRef.current.srcObject = screenStreamRef.current;
    }
  }, [screenMode]);

  useEffect(() => {
    return () => {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
    };
  }, []);

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenMode('none');
  };

  const handleToggleScreenShare = async () => {
    if (screenMode !== 'none') {
      stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setScreenMode('demo');
      return;
    }

    try {
      setScreenError(null);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          stopScreenShare();
        });
      }
      setScreenMode('real');
    } catch {
      // Fallback smoothly to interactive Demo Code/Slide share if user cancels or denies
      setScreenMode('demo');
    }
  };

  const handleTriggerReaction = (emoji: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const leftPct = 18 + Math.floor(Math.random() * 64);
    setFloatingReactions((prev) => [...prev, { id, emoji, leftPct }]);
    setReactionPickerOpen(false);
    const tid = window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2300);
    replyTimersRef.current.push(tid);
  };

  const handleSendRoomChat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text) return;

    const nowLabel = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    setChatMessages((prev) => [
      ...prev,
      {
        id: `rc-${Date.now()}`,
        sender: 'Bạn',
        text,
        time: nowLabel,
        isSelf: true,
      },
    ]);
    setChatInput('');

    // Teammate simulated reply after 1.3s
    const reply =
      MEETING_ROOM_AUTO_REPLIES[replyCursorRef.current % MEETING_ROOM_AUTO_REPLIES.length];
    replyCursorRef.current += 1;
    const tid = window.setTimeout(() => {
      const replyTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setChatMessages((prev) => [
        ...prev,
        {
          id: `rc-auto-${Date.now()}`,
          sender: reply.sender,
          text: reply.text,
          time: replyTime,
          isSelf: false,
        },
      ]);
    }, 1300);
    replyTimersRef.current.push(tid);
  };

  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
    };

    if (!cameraOn) {
      stopStream();
      setCameraError(null);
      return () => stopStream();
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ camera trực tiếp.');
      return () => stopStream();
    }

    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        setCameraError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Không thể bật camera (chưa cấp quyền hoặc không tìm thấy thiết bị).');
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [cameraOn]);

  // Ensure current user appears in participants list with live mic/camera state
  const activeParticipants = useMemo(() => {
    const hasSelf = meeting.participants.some((p) => p.id === CURRENT_USER_ID);
    const list = hasSelf
      ? meeting.participants
      : [
          {
            id: CURRENT_USER_ID,
            name: 'Nguyễn Văn A (Bạn)',
            email: 'sv.uth@ut.edu.vn',
            initials: 'NA',
            avatarKind: 'person-teal' as const,
            isHost,
            muted: !micOn,
            cameraOn,
          },
          ...meeting.participants,
        ];

    return list.map((p) =>
      p.id === CURRENT_USER_ID ? { ...p, muted: !micOn, cameraOn } : p,
    );
  }, [meeting.participants, isHost, micOn, cameraOn]);

  const handleCopy = () => {
    onCopyLink(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleEndAll = () => {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    setLeaveConfirmOpen(false);
    onEndMeetingForAll(meeting.id, `${minutes} phút`);
  };

  const gridColsClass =
    activeParticipants.length <= 1
      ? 'grid-cols-1 max-w-2xl mx-auto'
      : activeParticipants.length <= 4
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <>
      <div
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden bg-[#0a231c] text-white shadow-2xl transition-all duration-200 motion-reduce:transition-none',
          compact
            ? 'bottom-5 right-5 h-[520px] w-[min(92vw,760px)] rounded-2xl border border-emerald-500/30'
            : 'inset-0',
        )}
        role="dialog"
        aria-modal="true"
        aria-label={`Phòng họp ${meeting.title}`}
      >
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0B221B] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <UthMeetLogo variant="light" size="sm" className="hidden sm:inline-flex" />
            <span className="hidden h-5 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
            <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#F97316]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-meet-heading truncate text-sm font-bold text-white sm:text-base">
                  {meeting.title}
                </h2>
                {isHost && (
                  <Badge className="hidden bg-emerald-500/20 text-[11px] text-emerald-200 hover:bg-emerald-500/25 sm:inline-flex">
                    <Crown className="mr-1 h-3 w-3" /> Chủ phòng
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-200/80">
                <span className="font-meet-mono">{meeting.code}</span>
                <span>•</span>
                <span className="font-meet-mono tabular-nums">{formatElapsed(elapsedSeconds)}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  {meeting.joinPolicy === 'approval' ? (
                    <>
                      <Lock className="h-3 w-3 text-[#F97316]" /> Cần phê duyệt
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3 w-3 text-[#10B981]" /> Vào thẳng
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleCopy}
              className="h-8 gap-1.5 rounded-full bg-white/10 px-3 text-xs text-white hover:bg-white/20 hover:text-white"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Đã sao chép link' : 'Sao chép link'}</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={compact ? 'Mở toàn màn hình' : 'Thu gọn cửa sổ họp'}
              onClick={() => setCompact((v) => !v)}
              className="h-8 w-8 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white"
            >
              {compact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {/* Main body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Stage */}
          <div className="relative flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {/* Floating Reactions Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
            >
              {floatingReactions.map((r) => (
                <span
                  key={r.id}
                  className="animate-meet-float absolute bottom-8 text-3xl drop-shadow-md"
                  style={{ left: `${r.leftPct}%` }}
                >
                  {r.emoji}
                </span>
              ))}
            </div>

            {(cameraError || micError || screenError) && (
              <div className="space-y-1.5">
                {cameraError && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
                    {cameraError}
                  </div>
                )}
                {micError && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
                    {micError}
                  </div>
                )}
                {screenError && (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
                    {screenError}
                  </div>
                )}
              </div>
            )}

            {screenSharing && (
              <div className="flex min-h-[280px] flex-[2] flex-col overflow-hidden rounded-2xl border border-[#10B981]/40 bg-[#071914] shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B221B] px-4 py-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-emerald-100">
                    {screenMode === 'real' ? (
                      <MonitorUp className="h-4 w-4 text-[#10B981]" />
                    ) : (
                      <Code2 className="h-4 w-4 text-[#10B981]" />
                    )}
                    {screenMode === 'real'
                      ? 'Bạn đang trình bày màn hình'
                      : 'Đang trình chiếu Demo Code / Slide — UTH Meet'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setScreenMode((cur) => (cur === 'demo' ? 'none' : 'demo'))
                      }
                      className="h-7 rounded-lg bg-white/10 px-2.5 text-[11px] text-white hover:bg-white/20 hover:text-white"
                    >
                      {screenMode === 'demo' ? 'Tắt Demo' : 'Chuyển Demo Slide'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={stopScreenShare}
                      className="h-7 rounded-lg bg-red-500 px-3 text-xs font-semibold text-white hover:bg-red-600"
                    >
                      Dừng trình bày
                    </Button>
                  </div>
                </div>
                <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#06130F]">
                  {screenMode === 'real' ? (
                    <video
                      ref={screenVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="grid h-full w-full gap-4 p-5 md:grid-cols-2">
                      <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0B221B] p-4">
                        <div>
                          <span className="font-meet-mono text-[11px] text-[#10B981]">
                            SLIDE 04 / 12 · LẬP TRÌNH MẠNG
                          </span>
                          <h3 className="font-meet-heading mt-1.5 text-lg font-bold text-white">
                            Kiến trúc WebSocket & Signaling phòng họp UTH Meet
                          </h3>
                          <ul className="mt-3 space-y-2 text-xs text-emerald-100/85">
                            <li>• Xác thực JWT tài khoản trường @ut.edu.vn</li>
                            <li>• Đồng bộ trạng thái phòng chờ & duyệt thành viên</li>
                            <li>• Truyền tải Media SFU độ trễ thấp (dự kiến LiveKit)</li>
                          </ul>
                        </div>
                        <p className="font-meet-mono mt-4 text-[11px] text-emerald-300/75">
                          Khoa Công nghệ thông tin · ĐH GTVT TP.HCM
                        </p>
                      </div>
                      <pre className="font-meet-mono overflow-auto rounded-xl border border-white/10 bg-[#05100D] p-4 text-[11px] leading-relaxed text-emerald-200">
{`// WebSocket Meeting Signaling (Demo)
socket.on('room:approve', ({ roomId, userId }) => {
  const room = activeRooms.get(roomId);
  room.moveFromWaitingToActive(userId);
  io.to(roomId).emit('participants:updated', {
    count: room.participants.size,
  });
});`}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div
              className={cn(
                'grid w-full gap-3',
                screenSharing
                  ? 'shrink-0 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                  : cn('flex-1 auto-rows-fr', gridColsClass),
              )}
            >
              {activeParticipants.map((person, idx) => {
                const isSelf = person.id === CURRENT_USER_ID;
                const isPinned = pinnedId === person.id;
                const showLocalVideo = isSelf && cameraOn && !cameraError;
                const speakingSelf = isSelf && micOn && isSpeaking;
                const speakingRemote =
                  !isSelf &&
                  !person.muted &&
                  idx === simulatedSpeakerIdx % activeParticipants.length;
                const isActiveSpeaker = speakingSelf || speakingRemote;

                return (
                  <div
                    key={person.id}
                    className={cn(
                      'group relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border bg-[#0f352a] p-4 transition-all duration-200 motion-reduce:transition-none',
                      screenSharing ? 'min-h-[124px]' : 'min-h-[180px]',
                      isActiveSpeaker
                        ? 'border-[#10B981] ring-2 ring-[#10B981]/80 shadow-[0_0_24px_rgba(16,185,129,0.25)]'
                        : isPinned && !screenSharing
                          ? 'border-emerald-400 ring-2 ring-emerald-400/40 sm:col-span-2'
                          : 'border-white/10 hover:border-emerald-400/40',
                    )}
                  >
                    {showLocalVideo ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={cn(
                          'absolute inset-0 h-full w-full -scale-x-100 object-cover transition-all duration-300',
                          blurBackground && 'blur-[6px] scale-105',
                        )}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-center">
                        <div
                          className={cn(
                            'rounded-full transition-shadow duration-150',
                            screenSharing ? 'scale-100' : 'scale-125',
                            isActiveSpeaker && 'ring-4 ring-[#10B981]/60',
                          )}
                        >
                          <AvatarBadge kind={person.avatarKind} initials={person.initials} />
                        </div>
                        <p className="text-sm font-semibold text-white">{person.name}</p>
                        {!screenSharing && (
                          <p className="text-[11px] text-emerald-200/75">{person.email}</p>
                        )}
                      </div>
                    )}

                    {/* Top-right voice wave + pin + raise hand */}
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                      {isActiveSpeaker && (
                        <VoiceWaveIndicator
                          level={speakingSelf ? audioLevel : 0.72}
                          speaking
                          className="h-6 w-6 shadow-md"
                        />
                      )}
                      {isSelf && handRaised && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-slate-900">
                          <Hand className="h-3 w-3" /> Giơ tay
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setPinnedId((cur) => (cur === person.id ? null : person.id))}
                        aria-label={isPinned ? 'Bỏ ghim khung hình' : 'Ghim khung hình'}
                        className={cn(
                          'flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white transition-opacity duration-200 hover:bg-black/65',
                          isPinned ? 'opacity-100 text-emerald-300' : 'opacity-0 group-hover:opacity-100',
                        )}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Bottom-left name & mic status */}
                    <div
                      className={cn(
                        'absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs backdrop-blur-sm transition-colors duration-150',
                        isActiveSpeaker ? 'bg-[#0B5D42]/90 text-white' : 'bg-black/50 text-white',
                      )}
                    >
                      {person.muted ? (
                        <MicOff className="h-3.5 w-3.5 text-red-400" />
                      ) : isActiveSpeaker ? (
                        <VoiceWaveIndicator
                          level={speakingSelf ? audioLevel : 0.72}
                          speaking
                          className="h-4 w-4 bg-white/20"
                        />
                      ) : (
                        <Mic className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                      <span className="max-w-[160px] truncate font-medium">{person.name}</span>
                      {person.isHost && (
                        <Crown className="h-3 w-3 shrink-0 text-amber-300" aria-label="Chủ phòng" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Drawer: 2 Tabs (Chat phòng họp + Thành viên & Phòng chờ) — Full overlay on mobile */}
          {drawerOpen && (
            <aside className="fixed inset-0 z-30 flex w-full flex-col border-l border-white/10 bg-[#07211A] md:static md:inset-auto md:z-auto md:max-w-[340px] md:shrink-0">
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
                <div className="flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('chat')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      drawerTab === 'chat'
                        ? 'bg-[#0B5D42] text-white'
                        : 'text-emerald-200/80 hover:text-white',
                    )}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Chat phòng
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('people')}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      drawerTab === 'people'
                        ? 'bg-[#0B5D42] text-white'
                        : 'text-emerald-200/80 hover:text-white',
                    )}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Thành viên ({activeParticipants.length})
                    {meeting.waitingRoom.length > 0 && (
                      <span className="rounded-full bg-[#F97316] px-1.5 text-[10px] font-bold text-white">
                        {meeting.waitingRoom.length}
                      </span>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Đóng thanh bên"
                  className="rounded-lg p-1 text-emerald-200/80 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {drawerTab === 'chat' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-3 overflow-y-auto p-4">
                    {chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={cn(
                          'flex flex-col gap-1',
                          msg.isSelf ? 'items-end' : 'items-start',
                        )}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-emerald-200/70">
                          <span className="font-medium text-emerald-100">{msg.sender}</span>
                          <span className="font-meet-mono">{msg.time}</span>
                        </div>
                        <div
                          className={cn(
                            'max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed',
                            msg.isSelf
                              ? 'bg-[#0B5D42] text-white'
                              : 'bg-white/10 text-emerald-50',
                          )}
                        >
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendRoomChat}
                    className="flex items-center gap-2 border-t border-white/10 p-3"
                  >
                    <Input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Nhắn tin trong phòng họp..."
                      className="h-9 flex-1 border-white/15 bg-white/10 text-xs text-white placeholder:text-emerald-200/50 focus-visible:ring-[#10B981]"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      aria-label="Gửi tin nhắn phòng họp"
                      className="h-9 w-9 shrink-0 bg-[#10B981] text-white hover:bg-[#0D9488]"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                {/* Join Policy Control */}
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-100">
                      Quyền vào phòng
                    </span>
                    <span className="text-[11px] text-emerald-200/70">
                      Email @ut.edu.vn
                    </span>
                  </div>

                  {isHost ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateJoinPolicy(meeting.id, 'direct')}
                        className={cn(
                          'flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors',
                          meeting.joinPolicy === 'direct'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white/10 text-emerald-100 hover:bg-white/15',
                        )}
                      >
                        <Unlock className="h-3.5 w-3.5" /> Vào thẳng
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateJoinPolicy(meeting.id, 'approval')}
                        className={cn(
                          'flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors',
                          meeting.joinPolicy === 'approval'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/10 text-emerald-100 hover:bg-white/15',
                        )}
                      >
                        <Lock className="h-3.5 w-3.5" /> Phê duyệt
                      </button>
                    </div>
                  ) : (
                    <p className="flex items-start gap-1.5 text-[11px] text-emerald-200/80">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span>
                        Chế độ hiện tại:{' '}
                        <strong>
                          {meeting.joinPolicy === 'approval' ? 'Cần phê duyệt' : 'Vào thẳng'}
                        </strong>
                        . Chỉ chủ phòng được thay đổi cài đặt và duyệt người.
                      </span>
                    </p>
                  )}
                </div>

                {/* Waiting room */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-emerald-200/80">
                      Phòng chờ ({meeting.waitingRoom.length})
                    </span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onSimulateJoinRequest(meeting.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-white/20"
                      >
                        <UserPlus className="h-3 w-3" /> Mô phỏng xin vào
                      </button>
                    )}
                  </div>

                  {meeting.waitingRoom.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-white/15 px-3 py-3 text-center text-xs text-emerald-200/60">
                      Chưa có ai đang chờ duyệt.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {meeting.waitingRoom.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <AvatarBadge kind={item.avatarKind} initials={item.initials} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                              <p className="truncate text-[11px] text-emerald-100/75">{item.email}</p>
                            </div>
                          </div>
                          {isHost && (
                            <div className="mt-2.5 flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => onApproveAttendee(meeting.id, item.id)}
                                className="h-7 flex-1 gap-1 bg-emerald-500 text-xs text-white hover:bg-emerald-600"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Duyệt
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => onRejectAttendee(meeting.id, item.id)}
                                className="h-7 flex-1 gap-1 bg-white/10 text-xs text-red-200 hover:bg-red-500/30 hover:text-white"
                              >
                                <XCircle className="h-3.5 w-3.5" /> Từ chối
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Active participants */}
                <div>
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-emerald-200/80">
                    Đang trong phòng ({activeParticipants.length})
                  </span>
                  <div className="space-y-2">
                    {activeParticipants.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AvatarBadge kind={p.avatarKind} initials={p.initials} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-xs font-medium text-white">
                              <span className="truncate">{p.name}</span>
                              {p.isHost && (
                                <Crown className="h-3 w-3 shrink-0 text-amber-300" />
                              )}
                            </p>
                            <p className="truncate text-[11px] text-emerald-200/65">{p.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-emerald-200/80">
                          {p.muted ? (
                            <MicOff className="h-3.5 w-3.5 text-red-400" />
                          ) : p.id === CURRENT_USER_ID && isSpeaking ? (
                            <VoiceWaveIndicator level={audioLevel} speaking />
                          ) : (
                            <Mic className="h-3.5 w-3.5 text-emerald-300" />
                          )}
                          {p.cameraOn ? (
                            <Video className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <VideoOff className="h-3.5 w-3.5 text-slate-400" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              )}
            </aside>
          )}
        </div>

        {/* Bottom control bar */}
        <footer className="relative flex flex-wrap items-center justify-center gap-2 border-t border-white/10 bg-[#0B221B] px-3 py-2.5 sm:gap-2.5 sm:px-4 sm:py-3">
          <button
            type="button"
            onClick={() => setMicOn((v) => !v)}
            aria-label={micOn ? 'Tắt micro' : 'Bật micro'}
            className={cn(
              'relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150 motion-reduce:transition-none',
              !micOn
                ? 'bg-red-500 hover:bg-red-600'
                : isSpeaking
                  ? 'bg-[#10B981] text-white ring-4 ring-[#10B981]/40'
                  : 'bg-white/15 hover:bg-white/25',
            )}
          >
            {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setCameraOn((v) => !v)}
            aria-label={cameraOn ? 'Tắt camera' : 'Bật camera'}
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              cameraOn ? 'bg-white/15 hover:bg-white/25' : 'bg-red-500 hover:bg-red-600',
            )}
          >
            {cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setBlurBackground((v) => !v)}
            aria-label={blurBackground ? 'Tắt làm mờ hậu cảnh' : 'Làm mờ hậu cảnh'}
            title="Làm mờ hậu cảnh"
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              blurBackground ? 'bg-[#0D9488] text-white' : 'bg-white/15 hover:bg-white/25',
            )}
          >
            <Aperture className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={handleToggleScreenShare}
            aria-label={screenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
            title="Chia sẻ màn hình"
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              screenSharing ? 'bg-[#10B981] text-white' : 'bg-white/15 hover:bg-white/25',
            )}
          >
            <MonitorUp className="h-5 w-5" />
          </button>

          {/* Reactions Picker Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setReactionPickerOpen((v) => !v)}
              aria-label="Thả cảm xúc"
              title="Thả cảm xúc"
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
                reactionPickerOpen ? 'bg-[#F97316] text-white' : 'bg-white/15 hover:bg-white/25',
              )}
            >
              <Smile className="h-5 w-5" />
            </button>

            {reactionPickerOpen && (
              <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-[#0E2A22] px-2.5 py-1.5 shadow-xl">
                {ROOM_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleTriggerReaction(emoji)}
                    aria-label={`Thả cảm xúc ${emoji}`}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 hover:bg-white/10"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHandRaised((v) => !v)}
            aria-label={handRaised ? 'Hạ tay' : 'Giơ tay phát biểu'}
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              handRaised ? 'bg-[#F97316] text-white' : 'bg-white/15 hover:bg-white/25',
            )}
          >
            <Hand className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerOpen(true);
              setDrawerTab('chat');
            }}
            aria-label="Mở chat phòng họp"
            title="Chat phòng họp"
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              drawerOpen && drawerTab === 'chat'
                ? 'bg-[#0B5D42] text-white'
                : 'bg-white/15 hover:bg-white/25',
            )}
          >
            <MessageSquare className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (drawerOpen && drawerTab === 'people') {
                setDrawerOpen(false);
              } else {
                setDrawerOpen(true);
                setDrawerTab('people');
              }
            }}
            aria-label="Danh sách thành viên và phòng chờ"
            title="Thành viên & Phòng chờ"
            className={cn(
              'relative flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              drawerOpen && drawerTab === 'people'
                ? 'bg-[#0B5D42] text-white'
                : 'bg-white/15 hover:bg-white/25',
            )}
          >
            <Users className="h-5 w-5" />
            {meeting.waitingRoom.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F97316] px-1 text-[11px] font-bold text-white">
                {meeting.waitingRoom.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLeaveConfirmOpen(true)}
            className="ml-2 inline-flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-red-700 motion-reduce:transition-none"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Rời phòng</span>
          </button>
        </footer>
      </div>

      {/* Leave / End meeting confirmation dialog */}
      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="z-[60] max-w-md rounded-2xl border border-[#d7efe3] bg-white">
          <DialogHeader>
            <DialogTitle className="text-[#08493a]">
              Rời khỏi cuộc họp nhóm?
            </DialogTitle>
            <DialogDescription className="text-slate-600">
              {isHost
                ? 'Bạn là chủ phòng. Bạn có thể rời phòng tạm thời hoặc kết thúc cuộc họp cho tất cả thành viên.'
                : 'Bạn có chắc chắn muốn rời khỏi cuộc họp hiện tại không?'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveConfirmOpen(false)}
            >
              Ở lại phòng
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLeaveConfirmOpen(false);
                onLeave();
              }}
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Rời phòng
            </Button>
            {isHost && (
              <Button
                type="button"
                onClick={handleEndAll}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                Kết thúc cuộc họp
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
