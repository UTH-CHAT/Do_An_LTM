import type { AuthenticatedAccount } from '@/services/login';
import type { AvatarKind, ConversationItem } from './mockChat';

/**
 * TẠM THỜI: backend chưa có API danh sách hội thoại và thành viên nên khai báo theo dữ liệu mẫu
 * (backend/src/main/resources/db/dev/V2__seed_data.sql). Có API thì xóa file này.
 */

interface SeedUser {
  /** Id do MySQL tự tăng, chỉ đúng khi database được tạo mới từ dữ liệu mẫu. */
  id: string;
  identifier: string;
  name: string;
  initials: string;
  avatarKind: AvatarKind;
}

const SEED_USERS: SeedUser[] = [
  { id: '1', identifier: '0000000001', name: 'Sinh viên A', initials: 'A', avatarKind: 'person-teal' },
  { id: '2', identifier: '0000000002', name: 'Sinh viên B', initials: 'B', avatarKind: 'person-blue' },
  { id: '3', identifier: '0000000003', name: 'Sinh viên C', initials: 'C', avatarKind: 'person-pink' },
];

const SEED_ROOMS = [
  { serverId: '101', name: 'Phòng 101 (A-B)', isGroup: false, members: ['0000000001', '0000000002'] },
  {
    serverId: '103',
    name: 'Nhóm 103 (A-B-C)',
    isGroup: true,
    members: ['0000000001', '0000000002', '0000000003'],
  },
];

/** Tiền tố giúp id phòng thật không bao giờ trùng id phòng giả trong localStorage. */
const REALTIME_PREFIX = 'srv:';

export function isRealtimeRoom(conversationId: string): boolean {
  return conversationId.startsWith(REALTIME_PREFIX);
}

export function toRoomId(serverId: string): string {
  return REALTIME_PREFIX + serverId;
}

export function toServerId(roomId: string): string {
  return roomId.slice(REALTIME_PREFIX.length);
}

/** Chỉ tài khoản đăng nhập bằng backend mới có `id`; tài khoản demo không có phòng thật. */
export function getRealtimeRooms(account: AuthenticatedAccount): ConversationItem[] {
  if (!account.id) return [];
  return SEED_ROOMS.filter((room) => room.members.includes(account.identifier)).map((room) => ({
    id: toRoomId(room.serverId),
    name: room.name,
    preview: 'Chưa có tin nhắn mới',
    time: '',
    isGroup: room.isGroup,
    avatarKind: room.isGroup ? 'users' : 'person-teal',
    memberCount: room.members.length,
  }));
}

export function describeSender(account: AuthenticatedAccount, serverId: string, senderId: string) {
  const room = SEED_ROOMS.find((item) => item.serverId === serverId);
  // Cách suy tên phòng 101 chỉ đúng khi phòng có hai người, bỏ khi backend có API danh sách phòng.
  const peer =
    room?.members.length === 2
      ? SEED_USERS.find(
          (user) => room.members.includes(user.identifier) && user.identifier !== account.identifier,
        )
      : undefined;
  // Chỉ tin bảng id khi id của chính mình khớp, tránh gán nhầm tên trên database khác.
  const idsMatch = SEED_USERS.some(
    (user) => user.identifier === account.identifier && user.id === account.id,
  );
  const sender = peer ?? (idsMatch ? SEED_USERS.find((user) => user.id === senderId) : undefined);
  return {
    senderName: sender?.name ?? `Thành viên #${senderId}`,
    senderInitials: sender?.initials ?? '#',
    senderAvatar: sender?.avatarKind ?? ('person-amber' as const),
  };
}
