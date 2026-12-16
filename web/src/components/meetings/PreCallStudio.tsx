import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  Camera,
  Mic,
  MicOff,
  Video,
  VideoOff,
} from 'lucide-react';
import type { MeetingActivityItem } from '@/data/meetings';
import { cn } from '@/lib/utils';
import { AvatarBadge } from '../AvatarBadge';

interface PreCallStudioProps {
  userName: string;
  userInitials: string;
  micOn: boolean;
  cameraOn: boolean;
  blurBackground: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleBlur: () => void;
  activities: MeetingActivityItem[];
}

export function PreCallStudio({
  userName,
  userInitials,
  micOn,
  cameraOn,
  blurBackground,
  onToggleMic,
  onToggleCamera,
  onToggleBlur,
  activities,
}: PreCallStudioProps) {
  const [cameraFallbackNote, setCameraFallbackNote] = useState<string | null>(null);
  const [hasRealCameraStream, setHasRealCameraStream] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  // Manage real camera preview when cameraOn is true
  useEffect(() => {
    let cancelled = false;

    const stopCam = () => {
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setHasRealCameraStream(false);
    };

    if (!cameraOn) {
      stopCam();
      setCameraFallbackNote(null);
      return () => stopCam();
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraFallbackNote('Đang dùng khung studio mô phỏng (trình duyệt không hỗ trợ camera).');
      return () => stopCam();
    }

    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasRealCameraStream(true);
        setCameraFallbackNote(null);
      })
      .catch(() => {
        if (!cancelled) {
          setHasRealCameraStream(false);
          setCameraFallbackNote('Chưa cấp quyền camera — đã chuyển sang khung studio mô phỏng.');
        }
      });

    return () => {
      cancelled = true;
      stopCam();
    };
  }, [cameraOn]);

  // Manage real-time mic level meter when micOn is true
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let fallbackTimer = 0;
    let micStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    const cleanup = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (fallbackTimer) window.clearInterval(fallbackTimer);
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) audioCtx.close().catch(() => {});
    };

    if (!micOn) {
      cleanup();
      setMicLevel(0);
      return () => cleanup();
    }

    const startSimulatedMeter = () => {
      fallbackTimer = window.setInterval(() => {
        if (!cancelled) {
          setMicLevel(0.14 + Math.random() * 0.42);
        }
      }, 220);
    };

    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) {
      startSimulatedMeter();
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
        audioCtx = new window.AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);

        const buffer = new Uint8Array(analyser.fftSize);
        let lastEmit = 0;

        const tick = (ts: number) => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(buffer);
          let sumSq = 0;
          for (let i = 0; i < buffer.length; i += 1) {
            const norm = (buffer[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / buffer.length);
          const level = Math.min(1, rms * 6.5);
          if (ts - lastEmit >= 60) {
            lastEmit = ts;
            setMicLevel(level);
          }
          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!cancelled) {
          startSimulatedMeter();
        }
      });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [micOn]);

  const bars = [0.55, 0.85, 1, 0.78, 0.6, 0.92, 0.7, 0.48];

  return (
    <div className="flex flex-col gap-5">
      {/* Pre-Call Studio Card */}
      <div className="rounded-2xl border border-[#0E2A22]/[0.08] bg-white p-4 shadow-[0_1px_2px_rgba(14,42,34,0.04)]">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-meet-heading text-[15px] font-bold text-[#0E2A22]">
              Pre-Call Studio
            </h2>
            <p className="text-xs text-[#4C5E55]">Kiểm tra nhanh trước khi vào phòng</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F9F8] px-2.5 py-1 text-[11px] font-medium text-[#0B5D42]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            Sẵn sàng
          </span>
        </div>

        {/* Camera Preview Box */}
        <div className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl bg-[#0E2A22] text-white">
          {cameraOn && hasRealCameraStream ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={cn(
                'h-full w-full -scale-x-100 object-cover transition-all duration-300',
                blurBackground && 'blur-[6px] scale-105',
              )}
            />
          ) : (
            <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
              {blurBackground && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[#0B5D42]/45 backdrop-blur-md"
                />
              )}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className="scale-110">
                  <AvatarBadge kind="person-teal" initials={userInitials} />
                </div>
                <p className="text-sm font-semibold text-white">{userName}</p>
                {!cameraOn && (
                  <button
                    type="button"
                    onClick={onToggleCamera}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/25"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Thử Camera thật
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Subtle status overlay */}
          {blurBackground && (
            <span className="absolute left-2.5 top-2.5 rounded-md bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              Đang làm mờ hậu cảnh
            </span>
          )}
        </div>

        {cameraFallbackNote && (
          <p className="mt-2 rounded-lg bg-[#F7F9F8] px-2.5 py-1.5 text-[11px] text-[#4C5E55]">
            {cameraFallbackNote}
          </p>
        )}

        {/* Controls + Live Mic Level Meter */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={micOn ? 'Tắt micro' : 'Bật micro'}
              title={micOn ? 'Tắt micro' : 'Bật micro'}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
                micOn
                  ? 'border-[#0E2A22]/10 bg-[#F7F9F8] text-[#0E2A22] hover:bg-[#e8f0ec]'
                  : 'border-[#F97316]/30 bg-[#F97316]/10 text-[#F97316]',
              )}
            >
              {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleCamera}
              aria-label={cameraOn ? 'Tắt camera' : 'Bật camera'}
              title={cameraOn ? 'Tắt camera' : 'Bật camera'}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-lg border transition-colors',
                cameraOn
                  ? 'border-[#0B5D42]/30 bg-[#0B5D42] text-white hover:bg-[#094c36]'
                  : 'border-[#0E2A22]/10 bg-[#F7F9F8] text-[#0E2A22] hover:bg-[#e8f0ec]',
              )}
            >
              {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleBlur}
              aria-label={blurBackground ? 'Tắt làm mờ hậu cảnh' : 'Làm mờ hậu cảnh'}
              title="Làm mờ hậu cảnh"
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                blurBackground
                  ? 'border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488]'
                  : 'border-[#0E2A22]/10 bg-[#F7F9F8] text-[#0E2A22] hover:bg-[#e8f0ec]',
              )}
            >
              <Aperture className="h-3.5 w-3.5" />
              <span>Làm mờ</span>
            </button>
          </div>

          {/* Live Mic Equalizer Meter */}
          <div
            className="flex h-9 items-center gap-[3px] rounded-lg border border-[#0E2A22]/[0.08] bg-[#F7F9F8] px-2.5"
            aria-label="Mức âm lượng micro"
          >
            {bars.map((weight, idx) => {
              const heightPct = micOn ? Math.max(18, Math.round(micLevel * weight * 100)) : 16;
              return (
                <span
                  key={idx}
                  className={cn(
                    'w-[3px] rounded-full transition-all duration-75 motion-reduce:transition-none',
                    micOn && micLevel > 0.08 ? 'bg-[#10B981]' : 'bg-[#0E2A22]/20',
                  )}
                  style={{ height: `${Math.min(100, heightPct)}%` }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="rounded-2xl border border-[#0E2A22]/[0.08] bg-white p-4 shadow-[0_1px_2px_rgba(14,42,34,0.04)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-meet-heading flex items-center gap-2 text-[15px] font-bold text-[#0E2A22]">
            <Activity className="h-4 w-4 text-[#0D9488]" />
            Hoạt động gần đây
          </h2>
          <span className="font-meet-mono text-[11px] text-[#4C5E55]">Live</span>
        </div>

        <ul className="space-y-3">
          {activities.slice(0, 5).map((item) => (
            <li key={item.id} className="flex items-start gap-2.5 text-xs">
              <span
                className={cn(
                  'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                  item.tone === 'waiting' && 'bg-[#F97316]',
                  item.tone === 'live' && 'bg-[#10B981]',
                  item.tone === 'schedule' && 'bg-[#0D9488]',
                  item.tone === 'neutral' && 'bg-[#0E2A22]/30',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="leading-relaxed text-[#0E2A22]">
                  <strong className="font-semibold">{item.actor}</strong> {item.action}
                </p>
                <span className="font-meet-mono text-[11px] text-[#4C5E55]">{item.time}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
