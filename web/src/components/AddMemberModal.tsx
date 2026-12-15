import { useState, type FormEvent } from 'react';
import { Icon } from './Icons';

interface AddMemberModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string) => void;
}

export function AddMemberModal({ open, onClose, onAdd }: AddMemberModalProps) {
  const [name, setName] = useState('');

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName('');
    onClose();
  }

  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-label="Thêm thành viên"
      onClick={onClose}
    >
      <form className="modalcard" onSubmit={handleSubmit} onClick={(event) => event.stopPropagation()}>
        <div className="modalhead">
          <h2>Thêm thành viên</h2>
          <button type="button" className="icon" aria-label="Đóng" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Tên hoặc email UTH"
          autoFocus
        />
        <div className="modalactions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="primary">
            Thêm
          </button>
        </div>
      </form>
    </div>
  );
}
