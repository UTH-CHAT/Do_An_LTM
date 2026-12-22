import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Loader2,
  Lock,
  Mic,
  MicOff,
  ShieldCheck,
  Unlock,
  Video,
  VideoOff,
  XCircle,
} from 'lucide-react';
import {
  buildMeetingLink,
  isValidSchoolEmail,
  SCHOOL_EMAIL_CONFIG,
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
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';

interface MeetingLobbyDialogProps {
  meeting: MeetingItem | null;
  open: boolean;
  defaultEmail: string;
  initialMicOn?: boolean;
  userName: string;
  userInitials: string;
  onOpenChange: (open: boolean) => void;
  onEnterRoom: (meeting: MeetingItem, options: { micOn: boolean; cameraOn: boolean; email: string }) => void;
  onCopyLink: (link: string) => void;
}

export function MeetingLobbyDialog({
  meeting,
  open,
  defaultEmail,
  initialMicOn = true,
  userName,
  userInitials,
  onOpenChange,
  onEnterRoom,
  onCopyLink,
}: MeetingLobbyDialogProps) {
  const [micOn, setMicOn] = useState(initialMicOn);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [email, setEmail] = useState(defaultEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [approvalState, setApprovalState] = useState<'idle' | 'waiting' | 'rejected'>('idle');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isHost = meeting ? meeting.hostUserId === CURRENT_USER_ID : false;
  const requiresApproval = Boolean(meeting && meeting.joinPolicy === 'approval' && !isHost);

  useEffect(() => {
    if (!open) {
      setApprovalState('idle');
      setEmailError(null);
      setCameraError(null);
      setCopied(false);
      return;
    }
    setEmail(defaultEmail);
  }, [open, defaultEmail, meeting?.id]);

  // Manage local camera preview stream
  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (!open || !cameraOn) {
      stopStream();
      setCameraError(null);
      return () => stopStream();
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ xem trước camera (đang dùng chế độ mô phỏng).');
      return () => stopStream();
    }

    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Không thể truy cập camera (thiết bị chưa cấp quyền hoặc không có camera).');
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, cameraOn]);

  if (!meeting) return null;

  const link = buildMeetingLink(meeting.code);

  const handleCopy = () => {
    onCopyLink(link);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleJoinClick = () => {
    const trimmedEmail = email.trim();
    if (!isValidSchoolEmail(trimmedEmail)) {
      setEmailError(
        `Chỉ chấp nhận tài khoản email trường UTH (${SCHOOL_EMAIL_CONFIG.allowedDomains.map((d) => `@${d}`).join(', ')}).`,
      );
      return;
    }
    setEmailError(null);

    if (requiresApproval) {
      setApprovalState('waiting');
      return;
    }

    onEnterRoom(meeting, { micOn, cameraOn, email: trimmedEmail });
  };

  const handleSimulateApproved = () => {
    onEnterRoom(meeting, { micOn, cameraOn, email: email.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-24px)] max-w-3xl overflow-y-auto rounded-[20px] border border-[#d7efe3] bg-white p-0 shadow-2xl dark:border-[#232730] dark:bg-[#121418] dark:text-[#f1f3f7] sm:rounded-2xl">
        <div className="border-b border-[#e5f1eb] bg-[#f3faf6] px-6 py-4 dark:border-[#232730] dark:bg-[#161920]">
          <DialogHeader className="text-left">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[#0b5a43] text-white hover:bg-[#08493a] dark:bg-[#232833] dark:text-[#f1f3f7]">
                Phòng chờ họp nhóm
              </Badge>
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 text-xs',
                  meeting.joinPolicy === 'approval'
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-300',
                )}
              >
                {meeting.joinPolicy === 'approval' ? (
                  <>
                    <Lock className="h-3 w-3" /> Cần phê duyệt
                  </>
                ) : (
                  <>
                    <Unlock className="h-3 w-3" /> Vào thẳng
                  </>
                )}
              </Badge>
              {isHost && (
                <Badge variant="secondary" className="bg-[#d7efe3] text-[#08493a] dark:bg-[#1b1f27] dark:text-[#5eead4]">
                  Chủ phòng
                </Badge>
              )}
            </div>
            <DialogTitle className="mt-1 text-lg font-bold text-[#08493a] dark:text-[#f1f3f7]">
              {meeting.title}
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-[#9aa3b2]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#0b5a43] dark:text-[#5eead4]" />
                {meeting.date} · {meeting.startTime} – {meeting.endTime}
              </span>
              <span>Chủ phòng: {meeting.hostName}</span>
              <span className="font-mono font-semibold text-[#0b5a43] dark:text-[#5eead4]">Mã: {meeting.code}</span>
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="grid gap-6 p-6 md:grid-cols-[1.25fr_1fr]">
          {/* Camera preview */}
          <div className="flex flex-col gap-3">
            <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl bg-[#0b2a22] text-white shadow-inner">
              {cameraOn && !cameraError ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2.5 px-4 text-center">
                  <div className="scale-125">
                    <AvatarBadge kind="person-teal" initials={userInitials} />
                  </div>
                  <p className="text-sm font-medium text-emerald-50">{userName}</p>
                  <p className="text-xs text-emerald-200/80">
                    {cameraOn ? 'Không có tín hiệu camera' : 'Camera đang tắt'}
                  </p>
                </div>
              )}

              {/* Bottom controls overlay */}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-black/45 px-3 py-1.5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMicOn((v) => !v)}
                  aria-label={micOn ? 'Tắt micro' : 'Bật micro'}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
                    micOn
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : 'bg-red-500 text-white hover:bg-red-600',
                  )}
                >
                  {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCameraOn((v) => !v)}
                  aria-label={cameraOn ? 'Tắt camera' : 'Bật camera'}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none',
                    cameraOn
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : 'bg-red-500 text-white hover:bg-red-600',
                  )}
                >
                  {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {cameraError && (
              <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{cameraError}</span>
              </p>
            )}

            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d7efe3] bg-[#f3faf6] px-3 py-2 text-xs dark:border-[#232730] dark:bg-[#1b1f27]">
              <span className="truncate font-mono text-[#08493a] dark:text-[#cbd5e1]">{link}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopy}
                className="h-7 shrink-0 gap-1.5 border-[#8fd8b5] bg-white text-xs text-[#0b5a43] hover:bg-[#e8f6ee] dark:border-[#2e3544] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Đã sao chép' : 'Sao chép link'}
              </Button>
            </div>
          </div>

          {/* Right column: Auth check & Join action */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="lobby-school-email"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#08493a] dark:text-[#f1f3f7]"
                >
                  <ShieldCheck className="h-4 w-4 text-[#0b5a43] dark:text-[#5eead4]" />
                  Email tài khoản trường UTH
                </label>
                <Input
                  id="lobby-school-email"
                  type="email"
                  value={email}
                  disabled={approvalState === 'waiting'}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder={`ten@${SCHOOL_EMAIL_CONFIG.allowedDomains[0]}`}
                  className={cn(
                    'border-[#cde6da] focus-visible:ring-[#0b5a43] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7]',
                    emailError && 'border-red-400 focus-visible:ring-red-400',
                  )}
                />
                {emailError ? (
                  <p className="mt-1.5 flex items-start gap-1 text-xs font-medium text-red-600">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{emailError}</span>
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                    Bắt buộc dùng email đuôi{' '}
                    <span className="font-semibold text-[#0b5a43]">
                      {SCHOOL_EMAIL_CONFIG.allowedDomains.map((d) => `@${d}`).join(' / ')}
                    </span>
                    . (Kiểm tra tại Frontend chỉ là mô phỏng).
                  </p>
                )}
              </div>

              {approvalState === 'waiting' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                    Đang chờ chủ phòng ({meeting.hostName}) phê duyệt...
                  </div>
                  <p className="mt-1 text-[11px] text-amber-800/90">
                    Cuộc họp đang bật chế độ <strong>Cần phê duyệt</strong>. Bạn sẽ vào phòng ngay khi chủ phòng đồng ý.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSimulateApproved}
                      className="h-7 bg-[#0b5a43] text-xs text-white hover:bg-[#08493a]"
                    >
                      Mô phỏng: Chủ phòng duyệt
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setApprovalState('rejected')}
                      className="h-7 border-red-200 text-xs text-red-600 hover:bg-red-50"
                    >
                      Mô phỏng: Từ chối
                    </Button>
                  </div>
                </div>
              )}

              {approvalState === 'rejected' && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                  <div className="flex items-center gap-2 font-semibold">
                    <XCircle className="h-4 w-4 shrink-0 text-red-600" />
                    Yêu cầu tham gia đã bị chủ phòng từ chối
                  </div>
                  <p className="mt-1 text-[11px] text-red-700">
                    Vui lòng liên hệ chủ phòng hoặc thử gửi lại yêu cầu sau.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-100 pt-4">
              {approvalState === 'waiting' ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setApprovalState('idle')}
                  className="w-full"
                >
                  Hủy yêu cầu tham gia
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleJoinClick}
                  className="w-full bg-[#0b5a43] text-white transition-all duration-200 hover:bg-[#08493a] motion-reduce:transition-none"
                >
                  {requiresApproval ? 'Yêu cầu tham gia phòng họp' : 'Tham gia ngay'}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                className="w-full text-slate-600 hover:bg-slate-100"
              >
                Quay lại
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
