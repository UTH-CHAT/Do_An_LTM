import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Brush, Check, Crop, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { AttachmentItem } from '@/data/mockChat';
import { cn } from '@/lib/utils';

export interface ImageEditorDialogProps {
  open: boolean;
  attachment: AttachmentItem | null;
  onClose: () => void;
  onSave: (updated: AttachmentItem) => void;
}

type ToolMode = 'draw' | 'crop';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BRUSH_COLORS = [
  { label: 'Đỏ', value: '#ef4444' },
  { label: 'Vàng', value: '#f59e0b' },
  { label: 'Xanh UTH', value: '#0b5a43' },
  { label: 'Xanh dương', value: '#2563eb' },
  { label: 'Trắng', value: '#ffffff' },
  { label: 'Đen', value: '#111827' },
];

const BRUSH_SIZES = [
  { label: 'Mảnh', value: 3 },
  { label: 'Vừa', value: 6 },
  { label: 'Đậm', value: 12 },
];

const MAX_CANVAS_DIM = 1200;

function formatDataUrlSize(dataUrl: string): string {
  const base64 = dataUrl.split(',')[1] ?? '';
  const bytes = Math.round((base64.length * 3) / 4);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function ImageEditorDialog({
  open,
  attachment,
  onClose,
  onSave,
}: ImageEditorDialogProps) {
  const [tool, setTool] = useState<ToolMode>('draw');
  const [brushColor, setBrushColor] = useState<string>(BRUSH_COLORS[0].value);
  const [brushSize, setBrushSize] = useState<number>(6);
  const [history, setHistory] = useState<string[]>([]);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isPointerDown = useRef(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const cropStart = useRef<{ x: number; y: number } | null>(null);

  function drawDataUrlToCanvas(src: string, pushHistory = false) {
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const scale = Math.min(1, MAX_CANVAS_DIM / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (pushHistory) {
        setHistory([canvas.toDataURL('image/png')]);
      }
    };
    img.src = src;
  }

  useEffect(() => {
    if (!open || !attachment?.previewUrl) return;
    setTool('draw');
    setCropRect(null);
    setHistory([]);
    const src = attachment.previewUrl;
    const frame = window.requestAnimationFrame(() => {
      drawDataUrlToCanvas(src, true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, attachment]);

  function getCanvasCoords(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const point = getCanvasCoords(event);
    isPointerDown.current = true;

    if (tool === 'draw') {
      lastPoint.current = point;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = brushColor;
        ctx.beginPath();
        ctx.arc(point.x, point.y, brushSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      cropStart.current = point;
      setCropRect({ x: point.x, y: point.y, w: 0, h: 0 });
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPointerDown.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const point = getCanvasCoords(event);

    if (tool === 'draw' && lastPoint.current) {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.strokeStyle = brushColor;
      ctx.lineWidth = brushSize;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      lastPoint.current = point;
    } else if (tool === 'crop' && cropStart.current) {
      const x = Math.min(cropStart.current.x, point.x);
      const y = Math.min(cropStart.current.y, point.y);
      const w = Math.abs(point.x - cropStart.current.x);
      const h = Math.abs(point.y - cropStart.current.y);
      setCropRect({ x, y, w, h });
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (!isPointerDown.current) return;
    isPointerDown.current = false;
    lastPoint.current = null;
    cropStart.current = null;
    const canvas = canvasRef.current;
    if (canvas?.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    if (tool === 'draw' && canvas) {
      const snapshot = canvas.toDataURL('image/png');
      setHistory((prev) => [...prev.slice(-14), snapshot]);
    }
  }

  function applyCrop() {
    const canvas = canvasRef.current;
    if (!canvas || !cropRect || cropRect.w < 16 || cropRect.h < 16) return;

    const sx = Math.max(0, Math.round(cropRect.x));
    const sy = Math.max(0, Math.round(cropRect.y));
    const sw = Math.min(canvas.width - sx, Math.round(cropRect.w));
    const sh = Math.min(canvas.height - sy, Math.round(cropRect.h));
    if (sw < 16 || sh < 16) return;

    const temp = document.createElement('canvas');
    temp.width = sw;
    temp.height = sh;
    const tempCtx = temp.getContext('2d');
    if (!tempCtx) return;
    tempCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const nextDataUrl = temp.toDataURL('image/png');
    drawDataUrlToCanvas(nextDataUrl, false);
    setHistory((prev) => [...prev.slice(-14), nextDataUrl]);
    setCropRect(null);
    setTool('draw');
  }

  function handleRotateRight() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const temp = document.createElement('canvas');
    temp.width = canvas.height;
    temp.height = canvas.width;
    const ctx = temp.getContext('2d');
    if (!ctx) return;
    ctx.translate(temp.width / 2, temp.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    const nextDataUrl = temp.toDataURL('image/png');
    drawDataUrlToCanvas(nextDataUrl, false);
    setHistory((prev) => [...prev.slice(-14), nextDataUrl]);
    setCropRect(null);
  }

  function handleUndo() {
    if (history.length <= 1) return;
    const nextHistory = history.slice(0, -1);
    const previousSnapshot = nextHistory[nextHistory.length - 1];
    setHistory(nextHistory);
    setCropRect(null);
    if (previousSnapshot) {
      drawDataUrlToCanvas(previousSnapshot, false);
    }
  }

  function handleReset() {
    if (!attachment?.previewUrl) return;
    setCropRect(null);
    drawDataUrlToCanvas(attachment.previewUrl, true);
  }

  function handleSave() {
    const canvas = canvasRef.current;
    if (!canvas || !attachment) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave({
      ...attachment,
      previewUrl: dataUrl,
      size: formatDataUrlSize(dataUrl),
    });
    onClose();
  }

  const canvas = canvasRef.current;
  const cropStyle =
    cropRect && canvas && canvas.width > 0 && canvas.height > 0
      ? {
          left: `${(cropRect.x / canvas.width) * 100}%`,
          top: `${(cropRect.y / canvas.height) * 100}%`,
          width: `${(cropRect.w / canvas.width) * 100}%`,
          height: `${(cropRect.h / canvas.height) * 100}%`,
        }
      : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-3xl gap-3 overflow-y-auto p-4 sm:p-5">
        <DialogHeader>
          <DialogTitle>Chỉnh sửa hình ảnh</DialogTitle>
          <DialogDescription>
            Tô màu, cắt khung hoặc xoay ảnh trước khi gửi vào cuộc trò chuyện.
          </DialogDescription>
        </DialogHeader>

        {/* Thanh công cụ chỉnh sửa */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/60 p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={tool === 'draw' ? 'default' : 'outline'}
              onClick={() => {
                setTool('draw');
                setCropRect(null);
              }}
            >
              <Brush className="h-4 w-4" aria-hidden="true" />
              Tô màu
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool === 'crop' ? 'default' : 'outline'}
              onClick={() => {
                setTool('crop');
                setCropRect(null);
              }}
            >
              <Crop className="h-4 w-4" aria-hidden="true" />
              Cắt ảnh
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleRotateRight}>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Xoay 90°
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={history.length <= 1}
              onClick={handleUndo}
              title="Hoàn tác bước gần nhất"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Hoàn tác
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={history.length <= 1}
              onClick={handleReset}
              title="Khôi phục ảnh gốc"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Đặt lại
            </Button>
          </div>
        </div>

        {/* Tùy chọn màu/cỡ bút hoặc xác nhận cắt */}
        {tool === 'draw' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Màu vẽ:</span>
              {BRUSH_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  aria-label={`Chọn màu ${color.label}`}
                  title={color.label}
                  onClick={() => setBrushColor(color.value)}
                  style={{ backgroundColor: color.value }}
                  className={cn(
                    'h-6 w-6 cursor-pointer rounded-full border border-border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line',
                    brushColor === color.value && 'ring-2 ring-uth-deep ring-offset-2',
                  )}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">Nét bút:</span>
              {BRUSH_SIZES.map((size) => (
                <button
                  key={size.value}
                  type="button"
                  onClick={() => setBrushSize(size.value)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                    brushSize === size.value
                      ? 'bg-uth-deep text-white'
                      : 'bg-muted text-foreground hover:bg-muted/80',
                  )}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-uth-mint-soft/70 px-3 py-2 text-xs text-uth-deeper dark:bg-uth-deeper/70 dark:text-uth-mint">
            <span>Kéo chuột trên ảnh để chọn vùng muốn cắt.</span>
            <Button
              type="button"
              size="sm"
              disabled={!cropRect || cropRect.w < 16 || cropRect.h < 16}
              onClick={applyCrop}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Áp dụng cắt
            </Button>
          </div>
        )}

        {/* Khu vực Canvas chỉnh sửa */}
        <div className="flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl bg-neutral-950 p-3">
          <div className="relative inline-block max-w-full">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className={cn(
                'block max-h-[54dvh] max-w-full touch-none rounded-lg',
                tool === 'crop' ? 'cursor-crosshair' : 'cursor-crosshair',
              )}
            />
            {tool === 'crop' && cropStyle && cropRect && cropRect.w > 4 && cropRect.h > 4 && (
              <div
                aria-hidden="true"
                style={cropStyle}
                className="pointer-events-none absolute border-2 border-uth-line bg-uth-line/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
              />
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Hủy
          </Button>
          <Button type="button" onClick={handleSave}>
            <Check className="h-4 w-4" aria-hidden="true" />
            Lưu chỉnh sửa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
