import {
  CURRENT_USER_ID,
  type ChatMessage,
  type DirectoryUser,
  type GroupMembershipEvent,
  type MemberItem,
} from './mockChat';

export const MAX_GROUP_MEMBERS = 50;

export function findCurrentGroupOwner(members: MemberItem[]) {
  return members.find((member) => member.userId === CURRENT_USER_ID && member.groupRole === 'OWNER');
}

export function matchesMemberSearch(query: string, value: string): boolean {
  const normalize = (text: string) => text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd');

  return normalize(value).includes(normalize(query));
}

export function memberFromDirectory(conversationId: string, user: DirectoryUser): MemberItem {
  return {
    id: `${conversationId}-${user.id}-${createLocalId()}`,
    userId: user.id,
    name: user.name,
    role: user.title,
    groupRole: 'MEMBER',
    department: user.department,
    email: user.email,
    initials: user.initials,
    avatarKind: user.avatarKind,
  };
}

export function createLocalId(): string {
  return crypto.randomUUID?.() ?? Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function describeGroupEvent(event: GroupMembershipEvent) {
  switch (event.type) {
    case 'member-added':
      return event.actor.name
        ? { actor: event.actor.name, action: ' đã thêm ', ending: ' vào nhóm.' }
        : { actor: '', action: 'Đã thêm ', ending: ' vào nhóm.' };
    case 'member-removed':
      return { actor: event.actor.name, action: ' đã xóa ', ending: ' khỏi nhóm.' };
    case 'invite-joined':
      return { actor: '', action: '', ending: ' đã tham gia nhóm qua link mời.' };
    case 'member-left':
      return { actor: '', action: '', ending: ' đã rời nhóm.' };
    case 'owner-transferred':
      return {
        actor: event.actor.name,
        action: ' đã chuyển quyền chủ nhóm cho ',
        ending: '.',
      };
  }
}

export function createGroupMessage(conversationId: string, event: GroupMembershipEvent): ChatMessage {
  const { actor, action, ending } = describeGroupEvent(event);
  return {
    id: `system-${createLocalId()}`,
    conversationId,
    mine: false,
    time: new Date(event.occurredAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    text: `${actor}${action}${event.member.name}${ending}`,
    groupEvent: event,
  };
}
