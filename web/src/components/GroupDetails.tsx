import { useState } from 'react';
import { Link2 } from 'lucide-react';
import type { ConversationItem, MemberItem, SharedFileItem } from '../data/mockChat';
import { Input } from './ui/input';
import type { GroupManageTab } from './AddMemberModal';
import { AvatarBadge } from './AvatarBadge';
import { Icon } from './Icons';

interface GroupDetailsProps {
  conversation: ConversationItem;
  members: MemberItem[];
  files: SharedFileItem[];
  canManageGroup: boolean;
  onClose: () => void;
  onOpenGroupManager: (tab: GroupManageTab) => void;
  onCopyInvite: () => Promise<{ url: string; copied: boolean } | null>;
  onOpenSettings: () => void;
}

export function GroupDetails({
  conversation,
  members,
  files,
  canManageGroup,
  onClose,
  onOpenGroupManager,
  onCopyInvite,
  onOpenSettings,
}: GroupDetailsProps) {
  const memberCount = conversation.isGroup ? members.length : 2;
  const [copying, setCopying] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [manualInviteUrl, setManualInviteUrl] = useState('');

  async function copyInvite() {
    setCopying(true);
    setCopyStatus('');
    setManualInviteUrl('');
    const result = await onCopyInvite();
    if (!result) {
      setCopyStatus('Không thể tạo link mời. Vui lòng thử lại.');
    } else if (result.copied) {
      setCopyStatus('Đã sao chép link mời.');
    } else {
      setManualInviteUrl(result.url);
      setCopyStatus('Hãy chọn và sao chép link mời bên dưới.');
    }
    setCopying(false);
  }

  return (
    <aside className="details" aria-label={conversation.isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}>
      <div className="detailhead">
        <h2>{conversation.isGroup ? 'Thông tin nhóm' : 'Thông tin hội thoại'}</h2>
        <button
          type="button"
          className="icon"
          title="Đóng thông tin"
          aria-label="Đóng thông tin"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>

      <div className="profile">
        <AvatarBadge
          kind={conversation.avatarKind}
          initials={conversation.initials}
          avatarUrl={conversation.avatarUrl}
          size="large"
        />
        <strong>{conversation.name}</strong>
        <small>
          {conversation.isGroup
            ? `Nhóm · ${memberCount} thành viên`
            : 'Cuộc trò chuyện cá nhân 1-1'}
        </small>
      </div>

      {conversation.isGroup && (
        <div className="description">
          <span>{conversation.description || 'Chưa có mô tả nhóm.'}</span>
          {canManageGroup && (
            <button
              type="button"
              className="icon"
              title="Chỉnh sửa tên, mô tả & ảnh nhóm"
              aria-label="Chỉnh sửa thông tin nhóm"
              onClick={() => onOpenGroupManager('edit')}
            >
              <Icon name="edit" size={18} />
            </button>
          )}
        </div>
      )}

      <div className="section">
        {conversation.isGroup && (
          <button type="button" className="detailrow" onClick={() => onOpenGroupManager('members')}>
            <Icon name="groups" />
            <span>Thành viên ({memberCount})</span>
            <Icon name="chevronRight" />
          </button>
        )}
        {canManageGroup && (
          <>
            <button
              type="button"
              className="detailrow"
              onClick={() => onOpenGroupManager('add')}
            >
              <Icon name="contacts" />
              <span>Thêm thành viên</span>
              <Icon name="chevronRight" />
            </button>
            <button type="button" className="detailrow" disabled={copying} onClick={copyInvite}>
              <Link2 size={20} aria-hidden="true" />
              <span>Sao chép link mời nhóm</span>
              <Icon name="chevronRight" />
            </button>
            {copyStatus && (
              <p className="my-2 text-xs text-uth-deep dark:text-uth-mint" role="status">{copyStatus}</p>
            )}
            {manualInviteUrl && (
              <Input
                readOnly
                value={manualInviteUrl}
                aria-label="Link mời nhóm"
                onFocus={(event) => event.currentTarget.select()}
                className="my-2"
              />
            )}
          </>
        )}
        <button type="button" className="detailrow">
          <Icon name="file" />
          <span>Tệp đã chia sẻ ({files.length})</span>
          <Icon name="chevronRight" />
        </button>
        <button type="button" className="detailrow" onClick={onOpenSettings}>
          <Icon name="settings" />
          <span>Cài đặt giao diện</span>
          <Icon name="chevronRight" />
        </button>
      </div>

      {conversation.isGroup && (
        <div className="section">
          <h3>Thành viên nhóm</h3>
          {members.slice(0, 4).map((member) => (
            <div className="member" key={member.id}>
              <AvatarBadge kind={member.avatarKind} initials={member.initials} size="tiny" />
              <span>
                <strong>{member.name}</strong>
                <small>
                  {member.groupRole === 'OWNER' ? 'OWNER · Chủ nhóm' : `MEMBER · ${member.role}`}
                </small>
              </span>
            </div>
          ))}
          <button
            type="button"
            className="link"
            onClick={() => onOpenGroupManager('members')}
          >
            Xem tất cả thành viên ({memberCount}) ›
          </button>
        </div>
      )}

      <div className="section">
        <h3>Tệp đã chia sẻ gần đây</h3>
        {files.length === 0 ? (
          <small style={{ color: 'var(--muted)' }}>Chưa có tệp nào được chia sẻ.</small>
        ) : (
          files.map((file) => (
            <div className="shared" key={file.id}>
              <span className={`filetype ${file.kind}`}>
                {file.kind === 'word' ? 'W' : file.kind === 'pdf' ? 'PDF' : <Icon name="picture" size={18} />}
              </span>
              <span>
                <strong>{file.fileName}</strong>
                <small>{file.meta}</small>
              </span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
