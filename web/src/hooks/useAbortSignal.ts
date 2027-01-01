import { useCallback, useEffect, useRef } from 'react';

/**
 * Trả về hàm lấy tín hiệu hủy, bị hủy khi component bị gỡ. Gọi trong effect hoặc khi bấm nút, không gọi lúc render.
 */
export function useAbortSignal(): () => AbortSignal {
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
  }, []);

  return useCallback(() => {
    controllerRef.current ??= new AbortController();
    return controllerRef.current.signal;
  }, []);
}
