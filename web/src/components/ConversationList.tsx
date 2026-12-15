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
}: ConversationListProps) {
  return (
    <aside className="list" aria-label="Danh sách trò chuyện">
      <div className="listhead">
        <div className="heading">
          <h1>Trò chuyện</h1>
          <button
            type="button"
            className="icon"
            title="Tạo cuộc trò chuyện"
            aria-label="Tạo cuộc trò chuyện"
          >
            <Icon name="edit" />
          </button>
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

      {conversations.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`conversation${item.id === selectedId ? ' selected' : ''}`}
          onClick={() => onSelect(item.id)}
        >
          <AvatarBadge kind={item.avatarKind} initials={item.initials} />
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
      ))}
    </aside>
  );
}
