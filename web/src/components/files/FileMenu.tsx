import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Download, Ellipsis, Pin, PinOff, Trash2 } from 'lucide-react';
import type { StoredFile } from '@/services/files';

export interface FileActions {
  onOpen: (file: StoredFile) => void;
  onTogglePin: (file: StoredFile) => void;
  onDownload: (file: StoredFile) => void;
  onDelete: (file: StoredFile) => void;
}

const MENU_WIDTH = 196;
const MENU_HEIGHT = 142;

export function FileMenu({ file, actions }: { file: StoredFile; actions: FileActions }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const open = position !== null;

  function toggle() {
    if (open || !triggerRef.current) {
      setPosition(null);
      return;
    }
    const rect = triggerRef.current.getBoundingClientRect();
    const fitsBelow = rect.bottom + MENU_HEIGHT + 12 < window.innerHeight;
    setPosition({
      left: Math.max(8, rect.right - MENU_WIDTH),
      top: fitsBelow ? rect.bottom + 6 : Math.max(8, rect.top - MENU_HEIGHT - 6),
    });
  }

  useLayoutEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:enabled')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    function handleOutside(event: PointerEvent) {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.stopPropagation();
      event.preventDefault();
      setPosition(null);
      triggerRef.current?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:enabled'),
    );
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const index = items.indexOf(document.activeElement as HTMLElement);
    items[(index + step + items.length) % items.length]?.focus();
  }

  function run(action: (file: StoredFile) => void) {
    setPosition(null);
    triggerRef.current?.focus();
    action(file);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="fx-icon-btn"
        aria-label={`Thao tác khác với ${file.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      {position && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Thao tác với ${file.name}`}
          className="fx-scope fx-menu fx-glass"
          style={{ ...position, width: MENU_WIDTH }}
          onKeyDown={handleKeyDown}
          // Portal vẫn nổi bọt theo cây React; không để thẻ/hàng chứa menu nhận cú nhấp.
          onClick={(event) => event.stopPropagation()}
        >
          <button type="button" role="menuitem" onClick={() => run(actions.onTogglePin)}>
            {file.pinned ? <PinOff size={16} /> : <Pin size={16} />}
            {file.pinned ? 'Bỏ ghim' : 'Ghim'}
          </button>
          <button type="button" role="menuitem" disabled={!file.available} onClick={() => run(actions.onDownload)}>
            <Download size={16} />
            Tải xuống
          </button>
          <button type="button" role="menuitem" className="is-danger" onClick={() => run(actions.onDelete)}>
            <Trash2 size={16} />
            Xóa vĩnh viễn
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}
