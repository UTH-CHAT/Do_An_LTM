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
        speaking
          ? 'bg-[#0B5A43] text-white dark:bg-[#2E8B6E]'
          : 'bg-[#DCE8E2] text-[#4B635B] dark:bg-white/15 dark:text-slate-200',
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

  // Ephemeral Zoom-style Room Chat state (in-memory only, resets on leave/rejoin)
  const [joinedAtLabel] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  );
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const drawerOpenRef = useRef(drawerOpen);
  const drawerTabRef = useRef(drawerTab);
  const replyCursorRef = useRef(0);
  const replyTimersRef = useRef<number[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    drawerOpenRef.current = drawerOpen;
    drawerTabRef.current = drawerTab;
    if (drawerOpen && drawerTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [drawerOpen, drawerTab]);

  // Clear ephemeral chat immediately if switching rooms
  useEffect(() => {
    setChatMessages([]);
    setUnreadChatCount(0);
    setChatInput('');
  }, [meeting.id]);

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
      if (!drawerOpenRef.current || drawerTabRef.current !== 'chat') {
        setUnreadChatCount((c) => c + 1);
      }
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
          'fixed z-50 flex flex-col overflow-hidden bg-[#ECF3EF] text-[#162C25] shadow-2xl transition-[transform,opacity] duration-200 motion-reduce:transition-none dark:bg-[#0F1215] dark:text-[#E6ECF0]',
          compact
            ? 'bottom-5 right-5 h-[560px] w-[min(92vw,820px)] rounded-2xl border border-[#D5E4DC] dark:border-[#272E37]'
            : 'inset-0',
        )}
        role="dialog"
        aria-modal="true"
        aria-label={`Phòng họp ${meeting.title}`}
      >
        {/* Top bar — Quiet sage off-white chrome (DESIGN.md + Unslop) */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5E4DC] bg-[#F5F9F7] px-5 py-3.5 dark:border-[#272E37] dark:bg-[#15191E]">
          <div className="flex min-w-0 items-center gap-3.5">
            <UthMeetLogo variant="dark" size="sm" className="hidden sm:inline-flex" />
            <span className="hidden h-6 w-px bg-[#D5E4DC] dark:bg-[#272E37] sm:inline-block" aria-hidden="true" />
            <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#0B5A43] dark:bg-[#8FD8B5]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="truncate text-[18px] font-semibold leading-snug text-[#162C25] dark:text-[#E6ECF0] sm:text-[20px]">
                  {meeting.title}
                </h2>
                {isHost && (
                  <Badge className="hidden border border-[#CBE0D5] bg-[#E8F6EE] px-2.5 py-0.5 text-[13px] font-medium text-[#08493A] hover:bg-[#D7EFE3] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#8FD8B5] sm:inline-flex">
                    <Crown className="mr-1 h-3.5 w-3.5" /> Chủ phòng
                  </Badge>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[14px] text-[#4B635B] dark:text-[#98A4B0]">
                <span className="font-meet-mono font-medium">{meeting.code}</span>
                <span>•</span>
                <span className="font-meet-mono font-medium tabular-nums">{formatElapsed(elapsedSeconds)}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-medium">
                  {meeting.scheduledEndAt ? (
                    <><Lock className="h-3.5 w-3.5" /> Chỉ người được mời</>
                  ) : meeting.joinPolicy === 'approval' ? (
                    <>
                      <Lock className="h-3.5 w-3.5 text-[#B45309] dark:text-[#F59E0B]" /> Cần phê duyệt
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5 text-[#0B5A43] dark:text-[#8FD8B5]" /> Vào thẳng
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCopy}
              className="h-10 gap-2 rounded-full border-[#CFE0D7] bg-[#FAFCFB] px-4 text-[14.5px] font-medium text-[#162C25] transition-colors hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#232A33]"
            >
              {copied ? <Check className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" /> : <Copy className="h-4 w-4" />}
              <span className="hidden sm:inline">{copied ? 'Đã sao chép link' : 'Sao chép link'}</span>
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label={compact ? 'Mở toàn màn hình' : 'Thu gọn cửa sổ họp'}
              onClick={() => setCompact((v) => !v)}
              className="h-10 w-10 rounded-full border-[#CFE0D7] bg-[#FAFCFB] text-[#162C25] transition-colors hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#232A33]"
            >
              {compact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {/* Main body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Stage */}
          <div className="relative flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
            {/* Floating Reactions Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
            >
              {floatingReactions.map((r) => (
                <span
                  key={r.id}
                  className="animate-meet-float absolute bottom-8 text-4xl drop-shadow-sm"
                  style={{ left: `${r.leftPct}%` }}
                >
                  {r.emoji}
                </span>
              ))}
            </div>

            {(cameraError || micError || screenError) && (
              <div className="space-y-2">
                {cameraError && (
                  <div className="rounded-xl border border-[#E5C98B] bg-[#FBF4E2] px-4 py-2.5 text-[14.5px] font-medium text-[#6B4B0D] dark:border-amber-500/30 dark:bg-[#241E12] dark:text-amber-200">
                    {cameraError}
                  </div>
                )}
                {micError && (
                  <div className="rounded-xl border border-[#E5C98B] bg-[#FBF4E2] px-4 py-2.5 text-[14.5px] font-medium text-[#6B4B0D] dark:border-amber-500/30 dark:bg-[#241E12] dark:text-amber-200">
                    {micError}
                  </div>
                )}
                {screenError && (
                  <div className="rounded-xl border border-[#E5C98B] bg-[#FBF4E2] px-4 py-2.5 text-[14.5px] font-medium text-[#6B4B0D] dark:border-amber-500/30 dark:bg-[#241E12] dark:text-amber-200">
                    {screenError}
                  </div>
                )}
              </div>
            )}

            {screenSharing && (
              <div className="flex min-h-[280px] flex-[2] flex-col overflow-hidden rounded-2xl border border-[#D5E4DC] bg-[#FAFCFB] shadow-sm dark:border-[#272E37] dark:bg-[#15191E]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5E4DC] bg-[#F3FAF6] px-4 py-2.5 text-[14.5px] dark:border-[#272E37] dark:bg-[#1B2026]">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                    {screenMode === 'real' ? (
                      <MonitorUp className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" />
                    ) : (
                      <Code2 className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" />
                    )}
                    {screenMode === 'real'
                      ? 'Bạn đang trình bày màn hình'
                      : 'Đang trình chiếu Demo Code / Slide — UTH Meet'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setScreenMode((cur) => (cur === 'demo' ? 'none' : 'demo'))
                      }
                      className="h-8 rounded-lg border-[#CFE0D7] bg-[#FAFCFB] px-3 text-[13.5px] font-medium text-[#162C25] hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#E6ECF0]"
                    >
                      {screenMode === 'demo' ? 'Tắt Demo' : 'Chuyển Demo Slide'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={stopScreenShare}
                      className="h-8 rounded-lg bg-[#C93B32] px-3.5 text-[13.5px] font-semibold text-white hover:bg-[#B13028]"
                    >
                      Dừng trình bày
                    </Button>
                  </div>
                </div>
                <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#F3FAF6] dark:bg-[#0F1215]">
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
                      <div className="flex flex-col justify-between rounded-xl border border-[#D5E4DC] bg-[#FAFCFB] p-5 dark:border-[#272E37] dark:bg-[#1B2026]">
                        <div>
                          <span className="font-meet-mono text-[13px] font-medium text-[#0B5A43] dark:text-[#8FD8B5]">
                            Slide 04 / 12 · Lập trình mạng
                          </span>
                          <h3 className="mt-2 text-[20px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                            Kiến trúc WebSocket & Signaling phòng họp UTH Meet
                          </h3>
                          <ul className="mt-3.5 space-y-2.5 text-[15px] text-[#4B635B] dark:text-[#B8C2CC]">
                            <li>• Xác thực JWT tài khoản trường @ut.edu.vn</li>
                            <li>• Đồng bộ trạng thái phòng chờ & duyệt thành viên</li>
                            <li>• Truyền tải Media SFU độ trễ thấp (dự kiến LiveKit)</li>
                          </ul>
                        </div>
                        <p className="font-meet-mono mt-4 text-[13px] text-[#677E76] dark:text-[#98A4B0]">
                          Khoa Công nghệ thông tin · ĐH GTVT TP.HCM
                        </p>
                      </div>
                      <pre className="font-meet-mono overflow-auto rounded-xl border border-[#272E37] bg-[#161C20] p-5 text-[13.5px] leading-relaxed text-[#D7EFE3]">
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
                'grid w-full gap-4',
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
                      'group relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border bg-[#FAFCFB] p-5 transition-colors duration-200 motion-reduce:transition-none dark:bg-[#1B2026]',
                      screenSharing ? 'min-h-[132px]' : 'min-h-[200px]',
                      isActiveSpeaker
                        ? 'border-[#0B5A43] ring-2 ring-[#8FD8B5] dark:border-[#8FD8B5] dark:ring-[#8FD8B5]/40'
                        : isPinned && !screenSharing
                          ? 'border-[#0B5A43] ring-1 ring-[#0B5A43]/30 sm:col-span-2'
                          : 'border-[#D5E4DC] hover:border-[#B6CEC2] dark:border-[#272E37] dark:hover:border-[#39424E]',
                    )}
                  >
                    {showLocalVideo ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className={cn(
                          'absolute inset-0 h-full w-full -scale-x-100 object-cover transition-[filter,transform] duration-300',
                          blurBackground && 'blur-[6px] scale-105',
                        )}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-3 text-center">
                        <div
                          className={cn(
                            'rounded-full transition-shadow duration-150',
                            screenSharing ? 'scale-110' : 'scale-150 mb-1.5',
                            isActiveSpeaker && 'ring-4 ring-[#8FD8B5]/65 dark:ring-[#8FD8B5]/35',
                          )}
                        >
                          <AvatarBadge kind={person.avatarKind} initials={person.initials} />
                        </div>
                        <p className="text-[18px] font-semibold text-[#162C25] dark:text-[#E6ECF0] sm:text-[20px]">
                          {person.name}
                        </p>
                        {!screenSharing && (
                          <p className="text-[14.5px] text-[#4B635B] dark:text-[#98A4B0]">
                            {person.email}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Top-right voice wave + pin + raise hand */}
                    <div className="absolute right-3 top-3 flex items-center gap-2">
                      {isActiveSpeaker && (
                        <VoiceWaveIndicator
                          level={speakingSelf ? audioLevel : 0.72}
                          speaking
                          className="h-7 w-7 shadow-sm"
                        />
                      )}
                      {isSelf && handRaised && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C98B] bg-[#FBF4E2] px-3 py-1 text-[13.5px] font-semibold text-[#6B4B0D]">
                          <Hand className="h-3.5 w-3.5" /> Giơ tay
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setPinnedId((cur) => (cur === person.id ? null : person.id))}
                        aria-label={isPinned ? 'Bỏ ghim khung hình' : 'Ghim khung hình'}
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-full bg-[#162C25]/70 text-white transition-opacity duration-200 hover:bg-[#162C25]/85',
                          isPinned ? 'opacity-100 text-[#8FD8B5]' : 'opacity-0 group-hover:opacity-100',
                        )}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Bottom-left name & mic status */}
                    <div
                      className={cn(
                        'absolute bottom-3 left-3 flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[14.5px] transition-colors duration-150',
                        isActiveSpeaker
                          ? 'bg-[#0B5A43] text-white'
                          : showLocalVideo
                            ? 'bg-[#162C25]/75 text-white backdrop-blur-sm'
                            : 'border border-[#D5E4DC] bg-[#F3FAF6] text-[#162C25] dark:border-[#272E37] dark:bg-[#15191E] dark:text-[#E6ECF0]',
                      )}
                    >
                      {person.muted ? (
                        <MicOff className="h-4 w-4 text-[#C93B32] dark:text-[#F87171]" />
                      ) : isActiveSpeaker ? (
                        <VoiceWaveIndicator
                          level={speakingSelf ? audioLevel : 0.72}
                          speaking
                          className="h-4 w-4 bg-white/25"
                        />
                      ) : (
                        <Mic className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" />
                      )}
                      <span className="max-w-[200px] truncate font-medium">{person.name}</span>
                      {person.isHost && (
                        <Crown
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isActiveSpeaker || showLocalVideo
                              ? 'text-[#F6D58E]'
                              : 'text-[#B45309] dark:text-[#F59E0B]',
                          )}
                          aria-label="Chủ phòng"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Drawer: 2 Tabs (Chat phòng họp + Thành viên & Phòng chờ) — Full overlay on mobile */}
          {drawerOpen && (
            <aside className="fixed inset-0 z-30 flex w-full flex-col border-l border-[#D5E4DC] bg-[#F5F9F7] dark:border-[#272E37] dark:bg-[#15191E] md:static md:inset-auto md:z-auto md:max-w-[380px] md:shrink-0">
              <div className="flex items-center justify-between border-b border-[#D5E4DC] px-4 py-3 dark:border-[#272E37]">
                <div className="flex items-center gap-1 rounded-xl bg-[#E6F0EB] p-1 dark:bg-[#1B2026]">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('chat')}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[15px] font-medium transition-colors',
                      drawerTab === 'chat'
                        ? 'bg-[#FAFCFB] font-semibold text-[#08493A] shadow-sm dark:bg-[#252C35] dark:text-[#E6ECF0]'
                        : 'text-[#4B635B] hover:text-[#162C25] dark:text-[#98A4B0] dark:hover:text-[#E6ECF0]',
                    )}
                  >
                    <MessageSquare className="h-4 w-4" />
                    Chat phòng
                    {unreadChatCount > 0 && (
                      <span className="rounded-full bg-[#0B5A43] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        {unreadChatCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('people')}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[15px] font-medium transition-colors',
                      drawerTab === 'people'
                        ? 'bg-[#FAFCFB] font-semibold text-[#08493A] shadow-sm dark:bg-[#252C35] dark:text-[#E6ECF0]'
                        : 'text-[#4B635B] hover:text-[#162C25] dark:text-[#98A4B0] dark:hover:text-[#E6ECF0]',
                    )}
                  >
                    <Users className="h-4 w-4" />
                    Thành viên ({activeParticipants.length})
                    {meeting.waitingRoom.length > 0 && (
                      <span className="rounded-full bg-[#B45309] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                        {meeting.waitingRoom.length}
                      </span>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Đóng thanh bên"
                  className="rounded-lg p-1.5 text-[#4B635B] transition-colors hover:bg-[#E6F0EB] hover:text-[#162C25] dark:text-[#98A4B0] dark:hover:bg-[#1B2026] dark:hover:text-[#E6ECF0]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {drawerTab === 'chat' ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="border-b border-[#D5E4DC] bg-[#ECF3EF] px-4 py-3 text-[13.5px] leading-relaxed text-[#4B635B] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#98A4B0]">
                    Tin nhắn chỉ hiển thị từ lúc bạn vào phòng (<strong className="font-semibold text-[#162C25] dark:text-[#E6ECF0]">{joinedAtLabel}</strong>) và
                    tự xóa khi bạn rời phòng.
                  </div>

                  <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
                    {chatMessages.length === 0 ? (
                      <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBE0D5] bg-[#FAFCFB]/80 px-5 py-8 text-center dark:border-[#272E37] dark:bg-[#1B2026]/60">
                        <MessageSquare className="mb-2.5 h-7 w-7 text-[#677E76] dark:text-[#98A4B0]" />
                        <p className="text-[15.5px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                          Chưa có tin nhắn trong phiên họp này
                        </p>
                        <p className="mt-1 text-[14px] text-[#4B635B] dark:text-[#98A4B0]">
                          Gửi tin nhắn tới mọi người đang có mặt trong phòng.
                        </p>
                      </div>
                    ) : (
                      chatMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={cn(
                            'flex flex-col gap-1',
                            msg.isSelf ? 'items-end' : 'items-start',
                          )}
                        >
                          <div className="flex items-center gap-2 text-[13px] text-[#677E76] dark:text-[#98A4B0]">
                            <span className="font-medium text-[#162C25] dark:text-[#E6ECF0]">{msg.sender}</span>
                            <span className="font-meet-mono">{msg.time}</span>
                          </div>
                          <div
                            className={cn(
                              'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15.5px] leading-relaxed',
                              msg.isSelf
                                ? 'bg-[#0B5A43] text-white dark:bg-[#232A33] dark:text-[#E6ECF0]'
                                : 'border border-[#D5E4DC] bg-[#FAFCFB] text-[#162C25] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#E6ECF0]',
                            )}
                          >
                            {msg.text}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={handleSendRoomChat}
                    className="flex items-center gap-2 border-t border-[#D5E4DC] bg-[#F5F9F7] p-3.5 dark:border-[#272E37] dark:bg-[#15191E]"
                  >
                    <Input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Nhắn tin trong phòng họp..."
                      className="h-11 flex-1 rounded-full border-[#CFE0D7] bg-[#FAFCFB] px-4 text-[15px] text-[#162C25] placeholder:text-[#677E76] focus-visible:ring-[#0B5A43] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:placeholder:text-[#7F8A96]"
                    />
                    <Button
                      type="submit"
                      size="icon"
                      aria-label="Gửi tin nhắn phòng họp"
                      className="h-11 w-11 shrink-0 rounded-full bg-[#0B5A43] text-white transition-colors hover:bg-[#08493A] dark:bg-[#252C35] dark:hover:bg-[#303945]"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="flex-1 space-y-5 overflow-y-auto p-4">
                {/* Join Policy Control */}
                <div className="rounded-2xl border border-[#D5E4DC] bg-[#FAFCFB] p-3.5 dark:border-[#272E37] dark:bg-[#1B2026]">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                      Quyền vào phòng
                    </span>
                    <span className="text-[13px] text-[#677E76] dark:text-[#98A4B0]">
                      Email @ut.edu.vn
                    </span>
                  </div>

                  {meeting.scheduledEndAt ? (
                    <p className="text-sm text-muted-foreground">Phòng họp mô phỏng chỉ hiển thị với người được mời từ sự kiện.</p>
                  ) : isHost ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateJoinPolicy(meeting.id, 'direct')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[14px] font-medium transition-colors',
                          meeting.joinPolicy === 'direct'
                            ? 'bg-[#0B5A43] text-white dark:bg-[#252C35]'
                            : 'border border-[#D5E4DC] bg-[#F5F9F7] text-[#162C25] hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#15191E] dark:text-[#B8C2CC]',
                        )}
                      >
                        <Unlock className="h-4 w-4" /> Vào thẳng
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateJoinPolicy(meeting.id, 'approval')}
                        className={cn(
                          'flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[14px] font-medium transition-colors',
                          meeting.joinPolicy === 'approval'
                            ? 'bg-[#B45309] text-white'
                            : 'border border-[#D5E4DC] bg-[#F5F9F7] text-[#162C25] hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#15191E] dark:text-[#B8C2CC]',
                        )}
                      >
                        <Lock className="h-4 w-4" /> Phê duyệt
                      </button>
                    </div>
                  ) : (
                    <p className="flex items-start gap-2 text-[13.5px] leading-relaxed text-[#4B635B] dark:text-[#98A4B0]">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309] dark:text-[#F59E0B]" />
                      <span>
                        Chế độ hiện tại:{' '}
                        <strong className="font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                          {meeting.joinPolicy === 'approval' ? 'Cần phê duyệt' : 'Vào thẳng'}
                        </strong>
                        . Chỉ chủ phòng được thay đổi cài đặt và duyệt người.
                      </span>
                    </p>
                  )}
                </div>

                {/* Waiting room */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-[#4B635B] dark:text-[#98A4B0]">
                      Phòng chờ ({meeting.waitingRoom.length})
                    </span>
                    {isHost && !meeting.scheduledEndAt && (
                      <button
                        type="button"
                        onClick={() => onSimulateJoinRequest(meeting.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#CFE0D7] bg-[#FAFCFB] px-2.5 py-1.5 text-[13px] font-medium text-[#0B5A43] transition-colors hover:bg-[#E8F6EE] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#8FD8B5]"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Mô phỏng xin vào
                      </button>
                    )}
                  </div>

                  {meeting.waitingRoom.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#CBE0D5] bg-[#FAFCFB] px-3.5 py-4 text-center text-[14.5px] text-[#677E76] dark:border-[#272E37] dark:bg-[#1B2026] dark:text-[#98A4B0]">
                      Chưa có ai đang chờ duyệt
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {meeting.waitingRoom.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#E5C98B] bg-[#FBF4E2] p-3 dark:border-amber-500/30 dark:bg-[#241E12]"
                        >
                          <div className="flex items-center gap-3">
                            <AvatarBadge kind={item.avatarKind} initials={item.initials} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[15px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">{item.name}</p>
                              <p className="truncate text-[13.5px] text-[#4B635B] dark:text-[#98A4B0]">{item.email}</p>
                            </div>
                          </div>
                          {isHost && (
                            <div className="mt-3 flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => onApproveAttendee(meeting.id, item.id)}
                                className="h-9 flex-1 gap-1.5 bg-[#0B5A43] text-[14px] font-medium text-white hover:bg-[#08493A]"
                              >
                                <CheckCircle2 className="h-4 w-4" /> Duyệt
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => onRejectAttendee(meeting.id, item.id)}
                                className="h-9 flex-1 gap-1.5 border-[#E2B4B0] bg-[#FAFCFB] text-[14px] font-medium text-[#B13028] hover:bg-[#FDF2F2] dark:border-red-500/30 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/15"
                              >
                                <XCircle className="h-4 w-4" /> Từ chối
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
                  <span className="mb-2.5 block text-[14px] font-semibold text-[#4B635B] dark:text-[#98A4B0]">
                    Đang trong phòng ({activeParticipants.length})
                  </span>
                  <div className="space-y-2">
                    {activeParticipants.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-[#D5E4DC] bg-[#FAFCFB] px-3 py-2.5 dark:border-[#272E37] dark:bg-[#1B2026]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <AvatarBadge kind={p.avatarKind} initials={p.initials} />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-[15.5px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">
                              <span className="truncate">{p.name}</span>
                              {p.isHost && (
                                <Crown className="h-3.5 w-3.5 shrink-0 text-[#B45309] dark:text-[#F59E0B]" />
                              )}
                            </p>
                            <p className="truncate text-[13.5px] text-[#4B635B] dark:text-[#98A4B0]">{p.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[#4B635B] dark:text-[#98A4B0]">
                          {p.muted ? (
                            <MicOff className="h-4 w-4 text-[#C93B32] dark:text-[#F87171]" />
                          ) : p.id === CURRENT_USER_ID && isSpeaking ? (
                            <VoiceWaveIndicator level={audioLevel} speaking />
                          ) : (
                            <Mic className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" />
                          )}
                          {p.cameraOn ? (
                            <Video className="h-4 w-4 text-[#0B5A43] dark:text-[#8FD8B5]" />
                          ) : (
                            <VideoOff className="h-4 w-4 text-[#677E76]" />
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

        {/* Bottom control bar — Soft sage off-white chrome, toned-down semantic actions */}
        <footer className="relative flex flex-wrap items-center justify-center gap-2.5 border-t border-[#D5E4DC] bg-[#F5F9F7] px-4 py-3 dark:border-[#272E37] dark:bg-[#15191E] sm:gap-3 sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={() => setMicOn((v) => !v)}
            aria-label={micOn ? 'Tắt micro' : 'Bật micro'}
            className={cn(
              'relative flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none',
              !micOn
                ? 'bg-[#C93B32] text-white hover:bg-[#B13028]'
                : isSpeaking
                  ? 'bg-[#0B5A43] text-white ring-4 ring-[#8FD8B5]/60'
                  : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
            )}
          >
            {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => setCameraOn((v) => !v)}
            aria-label={cameraOn ? 'Tắt camera' : 'Bật camera'}
            className={cn(
              'flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              cameraOn
                ? 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]'
                : 'bg-[#C93B32] text-white hover:bg-[#B13028]',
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
              'flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              blurBackground
                ? 'bg-[#0B5A43] text-white'
                : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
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
              'flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              screenSharing
                ? 'bg-[#0B5A43] text-white'
                : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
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
                'flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
                reactionPickerOpen
                  ? 'bg-[#0B5A43] text-white'
                  : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
              )}
            >
              <Smile className="h-5 w-5" />
            </button>

            {reactionPickerOpen && (
              <div className="absolute bottom-14 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#D5E4DC] bg-[#FAFCFB] px-3 py-2 shadow-lg dark:border-[#272E37] dark:bg-[#1B2026]">
                {ROOM_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleTriggerReaction(emoji)}
                    aria-label={`Thả cảm xúc ${emoji}`}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform hover:scale-110 hover:bg-[#E8F6EE] dark:hover:bg-[#252C35]"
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
              'flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              handRaised
                ? 'bg-[#B45309] text-white'
                : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
            )}
          >
            <Hand className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (drawerOpen && drawerTab === 'chat') {
                setDrawerOpen(false);
              } else {
                setDrawerOpen(true);
                setDrawerTab('chat');
                setUnreadChatCount(0);
              }
            }}
            aria-label="Mở chat phòng họp"
            title="Chat phòng họp"
            className={cn(
              'relative flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              drawerOpen && drawerTab === 'chat'
                ? 'bg-[#D7EFE3] text-[#08493A] dark:bg-[#252C35] dark:text-[#E6ECF0]'
                : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
            )}
          >
            <MessageSquare className="h-5 w-5" />
            {unreadChatCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0B5A43] px-1 text-[11px] font-semibold text-white">
                {unreadChatCount}
              </span>
            )}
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
              'relative flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
              drawerOpen && drawerTab === 'people'
                ? 'bg-[#D7EFE3] text-[#08493A] dark:bg-[#252C35] dark:text-[#E6ECF0]'
                : 'bg-[#E6F0EB] text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35]',
            )}
          >
            <Users className="h-5 w-5" />
            {meeting.waitingRoom.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B45309] px-1 text-[11px] font-semibold text-white">
                {meeting.waitingRoom.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLeaveConfirmOpen(true)}
            className="ml-2 inline-flex h-12 items-center gap-2 rounded-full bg-[#C93B32] px-6 text-[15.5px] font-semibold text-white transition-colors duration-200 hover:bg-[#B13028] motion-reduce:transition-none"
          >
            <PhoneOff className="h-5 w-5" />
            <span>Rời phòng</span>
          </button>
        </footer>
      </div>

      {/* Leave / End meeting confirmation dialog */}
      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="z-[60] w-[calc(100vw-24px)] max-w-[520px] rounded-2xl border border-[#D5E4DC] bg-[#FAFCFB] p-5 text-[#162C25] dark:border-[#272E37] dark:bg-[#15191E] dark:text-[#E6ECF0] sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-[19px] font-semibold text-[#162C25] dark:text-[#E6ECF0]">
              Rời khỏi cuộc họp nhóm?
            </DialogTitle>
            <DialogDescription className="text-[15px] leading-relaxed text-[#4B635B] dark:text-[#98A4B0]">
              {isHost
                ? 'Bạn là chủ phòng. Bạn có thể rời phòng tạm thời hoặc kết thúc cuộc họp cho tất cả thành viên.'
                : 'Bạn có chắc chắn muốn rời khỏi cuộc họp hiện tại không?'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveConfirmOpen(false)}
              className="h-10 w-full rounded-full bg-[#E6F0EB] px-4 text-[14.5px] font-medium text-[#162C25] hover:bg-[#D7E7DF] dark:bg-[#1B2026] dark:text-[#E6ECF0] dark:hover:bg-[#252C35] sm:w-auto"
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
              className="h-10 w-full rounded-full bg-[#FCECEC] px-4 text-[14.5px] font-semibold text-[#B13028] hover:bg-[#F9DADA] dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 sm:w-auto"
            >
              Rời phòng
            </Button>
            {isHost && (
              <Button
                type="button"
                onClick={handleEndAll}
                className="h-10 w-full rounded-full bg-[#C93B32] px-5 text-[14.5px] font-semibold text-white hover:bg-[#B13028] sm:w-auto"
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
