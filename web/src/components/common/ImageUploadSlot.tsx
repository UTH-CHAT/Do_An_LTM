import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ImageUploadSlotProps {
  label: string;
  className?: string;
  variant?: 'card' | 'phone' | 'square';
  defaultSrc?: string;
  onChange?: (file: File) => void;
}

const variantClasses: Record<NonNullable<ImageUploadSlotProps['variant']>, string> = {
  card: 'aspect-[4/3] rounded-3xl',
  phone: 'aspect-[9/16] max-w-[300px] rounded-[2.25rem]',
  square: 'aspect-square rounded-3xl',
};

export function ImageUploadSlot({
  label,
  className,
  variant = 'card',
  defaultSrc,
  onChange,
}: ImageUploadSlotProps) {
  const inputId = useId();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [objectUrl]);

  const previewSrc = objectUrl ?? defaultSrc ?? null;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const nextUrl = URL.createObjectURL(file);
    setObjectUrl((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      return nextUrl;
    });
    onChange?.(file);
  }

  return (
    <div
      className={cn(
        'group relative w-full overflow-hidden transition-colors duration-300 focus-within:ring-2 focus-within:ring-uth-line motion-reduce:transition-none',
        variantClasses[variant],
        className,
        previewSrc
          ? 'border-0 bg-transparent'
          : 'border-2 border-dashed border-uth-line/70 bg-uth-mint-soft/40 hover:border-uth-deep',
      )}
    >
      {(!previewSrc || loading) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="h-full w-full bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer motion-reduce:animate-none" />
        </div>
      )}

      {previewSrc ? (
        <>
          <img
            key={previewSrc}
            src={previewSrc}
            alt={label}
            onLoad={() => setLoading(false)}
            onError={() => setLoading(false)}
            className={cn(
              'absolute inset-0 block h-full w-full object-cover object-center animate-img-reveal motion-reduce:animate-none',
              loading && 'opacity-0',
            )}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-uth-deeper/80 px-3 py-1 text-xs font-medium text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-100 motion-reduce:transition-none"
          >
            Đổi ảnh
          </span>
        </>
      ) : (
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-uth-mint/80 text-uth-deep shadow-sm transition-transform duration-300 group-hover:-translate-y-0.5 motion-reduce:transition-none">
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-current">Bấm để tải ảnh lên</p>
            <p className="text-xs opacity-75">{label}</p>
          </div>
        </div>
      )}

      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        aria-label={label}
        onChange={handleFileChange}
        className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
