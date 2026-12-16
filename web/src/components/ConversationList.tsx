import { MessageSquarePlus, Users } from 'lucide-react';
import type { ConversationItem } from '../data/mockChat';
import { AvatarBadge } from './AvatarBadge';
import { Icon } from './Icons';

export type FilterMode = 'all' | 'group' | 'direct';

interface ConversationListProps {
  conversations: ConversationItem[];
  selectedId: string;
  search: string;
  filter: FilterMode;
  onSelect: (id: string) => void;
  onSearchChange: (value: string) => void;
  onFilterChange: (mode: FilterMode) => void;
  onOpenNewChat: () => void;
  onOpenCreateGroup: () => void;
}

const filters: { id: FilterMode; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'group', label: 'Nhóm' },
  { id: 'direct', label: 'Cá nhân' },
];

export function ConversationList({
  conversations,
  selectedId,
  search,
  filter,
  onSelect,
  onSearchChange,
  onFilterChange,
  onOpenNewChat,
  onOpenCreateGroup,
}: ConversationListProps) {
  return (
    <aside className="list" aria-label="Danh sách trò chuyện">
      <div className="listhead">
        <div className="heading">
          <h1>Trò chuyện</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              className="icon"
              title="Cuộc trò chuyện mới (1-1)"
              aria-label="Cuộc trò chuyện mới"
              onClick={onOpenNewChat}
            >
              <MessageSquarePlus size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon"
              title="Tạo nhóm Chat mới"
              aria-label="Tạo nhóm Chat mới"
              onClick={onOpenCreateGroup}
            >
              <Users size={19} aria-hidden="true" />
            </button>
          </div>
        </div>

        <label className="search">
          <Icon name="search" size={20} />
          <input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Tìm kiếm trò chuyện, tin nhắn..."
          />
        </label>

        <div className="filters">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter${filter === item.id ? ' active' : ''}`}
              onClick={() => onFilterChange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {conversations.length === 0 ? (
        <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
          Không tìm thấy cuộc trò chuyện phù hợp.
        </div>
      ) : (
        conversations.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`conversation${item.id === selectedId ? ' selected' : ''}`}
            onClick={() => onSelect(item.id)}
            onPointerMove={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              event.currentTarget.style.setProperty('--glass-x', `${event.clientX - rect.left}px`);
              event.currentTarget.style.setProperty('--glass-y', `${event.clientY - rect.top}px`);
            }}
          >
            <AvatarBadge
              kind={item.avatarKind}
              initials={item.initials}
              avatarUrl={item.avatarUrl}
            />
            <span className="convtext">
              <strong>{item.name}</strong>
              <small>{item.preview}</small>
            </span>
            <span className="convmeta">
              <small>{item.time}</small>
              {item.pinned && <Icon name="pin" size={16} />}
              {item.unread ? <b>{item.unread}</b> : null}
            </span>
          </button>
        ))
      )}
    </aside>
  );
}
