import type { ConversationItem, MemberItem, SharedFileItem } from '../data/mockChat';
import { AvatarBadge } from './AvatarBadge';
import { Icon } from './Icons';

interface GroupDetailsProps {
  conversation: ConversationItem;
  members: MemberItem[];
  files: SharedFileItem[];
  onClose: () => void;
  onOpenAddMember: () => void;
  onOpenSettings: () => void;
}

export function GroupDetails({
  conversation,
  members,
  files,
  onClose,
  onOpenAddMember,
  onOpenSettings,
}: GroupDetailsProps) {
  return (
    <aside className="details" aria-label="Thông tin nhóm">
      <div className="detailhead">
        <h2>{conversation.isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}</h2>
        <button
          type="button"
          className="icon"
          title="Đóng thông tin nhóm"
          aria-label="Đóng thông tin nhóm"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="profile">
        <AvatarBadge kind={conversation.avatarKind} initials={conversation.initials} size="large" />
        <strong>{conversation.name}</strong>
        <small>
          {conversation.isGroup
            ? `Nhóm · ${conversation.memberCount ?? members.length} thành viên`
            : 'Cuộc trò chuyện cá nhân'}
        </small>
      </div>

      {conversation.description && (
        <div className="description">
          <span>{conversation.description}</span>
          <button type="button" className="icon" title="Sửa mô tả" aria-label="Sửa mô tả">
            <Icon name="edit" size={18} />
          </button>
        </div>
      )}

      <div className="section">
        <button type="button" className="detailrow" onClick={onOpenAddMember}>
          <Icon name="contacts" />
          <span>Thêm thành viên</span>
          <Icon name="chevronRight" />
        </button>
        <button type="button" className="detailrow">
          <Icon name="groups" />
          <span>Thành viên ({conversation.memberCount ?? members.length})</span>
          <Icon name="chevronRight" />
        </button>
        <button type="button" className="detailrow">
          <Icon name="file" />
          <span>Tệp đã chia sẻ (18)</span>
          <Icon name="chevronRight" />
        </button>
        <button type="button" className="detailrow" onClick={onOpenSettings}>
          <Icon name="settings" />
          <span>Cài đặt giao diện</span>
          <Icon name="chevronRight" />
        </button>
      </div>

      <div className="section">
        <h3>Thành viên tiêu biểu</h3>
        {members.map((member) => (
          <div className="member" key={member.id}>
            <AvatarBadge kind={member.avatarKind} initials={member.initials} size="tiny" />
            <span>
              <strong>{member.name}</strong>
              <small>{member.role}</small>
            </span>
          </div>
        ))}
        <button type="button" className="link">
          Xem tất cả thành viên ({conversation.memberCount ?? members.length}) ›
        </button>
      </div>

      <div className="section">
        <h3>Tệp đã chia sẻ gần đây</h3>
        {files.map((file) => (
          <div className="shared" key={file.id}>
            <span className={`filetype ${file.kind}`}>
              {file.kind === 'word' ? 'W' : file.kind === 'pdf' ? 'PDF' : <Icon name="picture" size={18} />}
            </span>
            <span>
              <strong>{file.fileName}</strong>
              <small>{file.meta}</small>
            </span>
            <button type="button" className="icon" title="Tải tệp" aria-label="Tải tệp">
              <Icon name="download" />
            </button>
          </div>
        ))}
        <button type="button" className="link">
          Xem tất cả tệp (18) ›
        </button>
      </div>
    </aside>
  );
}
