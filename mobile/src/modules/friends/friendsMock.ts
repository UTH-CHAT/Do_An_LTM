import type { FriendItem } from './types';

/**
 * Dữ liệu mẫu tạm thời để dựng và kiểm tra giao diện Danh bạ (W4-AND-01).
 * TODO (W4-BE-02): Thay bằng dữ liệu trả về từ API danh sách bạn bè.
 */
export const MOCK_FRIENDS: FriendItem[] = [
  {
    id: '101',
    identifier: 'GV000101',
    displayName: 'Trần Minh',
    subtitle: 'Trưởng khoa Công nghệ thông tin',
    isOnline: true,
  },
  {
    id: '102',
    identifier: 'GV000102',
    displayName: 'Nguyễn Thị Mai',
    subtitle: 'Giảng viên CNTT',
    isOnline: true,
  },
  {
    id: '103',
    identifier: 'GV000103',
    displayName: 'Lê Hoàng',
    subtitle: 'Giảng viên',
    isOnline: false,
  },
  {
    id: '104',
    identifier: '067206000203',
    displayName: 'Trần Quốc Bảo',
    subtitle: 'Sinh viên',
    isOnline: false,
  },
  {
    id: '1',
    identifier: '0000000001',
    displayName: 'Sinh viên A',
    subtitle: 'Phòng 101',
    isOnline: true,
  },
  {
    id: '105',
    identifier: '067206000315',
    displayName: 'Trần Hoàng Nam',
    subtitle: 'Sinh viên CNTT',
    isOnline: false,
  },
  {
    id: '106',
    identifier: '067206000428',
    displayName: 'Phạm Thị Bích Ngọc',
    subtitle: 'Sinh viên',
    isOnline: false,
  },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function filterAndSortFriends(
  friends: FriendItem[],
  rawQuery: string,
): FriendItem[] {
  const keyword = normalizeSearchText(rawQuery);
  const filtered = keyword
    ? friends.filter((friend) => {
        const nameMatch = normalizeSearchText(friend.displayName).includes(keyword);
        const idMatch = normalizeSearchText(friend.identifier).includes(keyword);
        const subtitleMatch = friend.subtitle
          ? normalizeSearchText(friend.subtitle).includes(keyword)
          : false;
        return nameMatch || idMatch || subtitleMatch;
      })
    : friends;

  return [...filtered].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, 'vi', { sensitivity: 'base' }),
  );
}
