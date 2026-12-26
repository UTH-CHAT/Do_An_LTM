import type { CurrentUser } from '@/modules/auth';
import type { ConversationSummary } from '@/types/contracts';

/**
 * TẠM THỜI: Backend chưa có API danh sách hội thoại và thành viên nên khai báo
 * khớp dữ liệu mẫu (`backend/src/main/resources/db/dev/V2__seed_data.sql` và `web/src/data/realtimeRooms.ts`).
 * Khi Backend có API danh sách phòng, thay file này bằng lời gọi REST.
 */

interface SeedUser {
  id: string;
  identifier: string;
  name: string;
}

interface SeedRoom {
  id: string;
  name: string;
  isGroup: boolean;
  members: string[];
}

const SEED_USERS: SeedUser[] = [
  { id: '1', identifier: '0000000001', name: 'Sinh viên A' },
  { id: '2', identifier: '0000000002', name: 'Sinh viên B' },
  { id: '3', identifier: '0000000003', name: 'Sinh viên C' },
];

const SEED_ROOMS: SeedRoom[] = [
  {
    id: '101',
    name: 'Phòng 101 (A–B)',
    isGroup: false,
    members: ['0000000001', '0000000002'],
  },
  {
    id: '103',
    name: 'Nhóm 103 (A–B–C)',
    isGroup: true,
    members: ['0000000001', '0000000002', '0000000003'],
  },
];

export function getRealtimeConversations(user: CurrentUser | null): ConversationSummary[] {
  if (!user) return [];

  const matched = SEED_ROOMS.filter((room) => room.members.includes(user.identifier));
  const roomsToShow = matched.length > 0 ? matched : SEED_ROOMS;

  return roomsToShow.map((room) => {
    let displayName = room.name;
    if (!room.isGroup && room.members.length === 2) {
      const peerIdentifier = room.members.find((id) => id !== user.identifier);
      const peer = SEED_USERS.find((item) => item.identifier === peerIdentifier);
      if (peer) {
        displayName = peer.name;
      }
    }

    return {
      id: room.id,
      name: displayName,
      isGroup: room.isGroup,
      lastMessagePreview: 'Chưa có tin nhắn mới',
      lastMessageAt: undefined,
      unreadCount: 0,
    };
  });
}

export function resolveSenderName(
  currentUser: CurrentUser | null,
  conversationId: string,
  senderId: string,
): string {
  if (currentUser && senderId === currentUser.id) {
    return currentUser.displayName;
  }

  const room = SEED_ROOMS.find((item) => item.id === conversationId);
  if (room && !room.isGroup && room.members.length === 2 && currentUser) {
    const peerIdentifier = room.members.find((id) => id !== currentUser.identifier);
    const peer = SEED_USERS.find((item) => item.identifier === peerIdentifier);
    if (peer) return peer.name;
  }

  const idsMatch = currentUser
    ? SEED_USERS.some((u) => u.identifier === currentUser.identifier && u.id === currentUser.id)
    : false;
  if (idsMatch) {
    const known = SEED_USERS.find((u) => u.id === senderId);
    if (known) return known.name;
  }

  return `Thành viên #${senderId}`;
}
