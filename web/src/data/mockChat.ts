export type AvatarKind =
  | 'users'
  | 'grad'
  | 'megaphone'
  | 'person-teal'
  | 'person-pink'
  | 'person-blue'
  | 'person-amber';

export interface ConversationItem {
  id: string;
  name: string;
  preview: string;
  time: string;
  isGroup: boolean;
  avatarKind: AvatarKind;
  initials?: string;
  pinned?: boolean;
  unread?: number;
  memberCount?: number;
  description?: string;
}

export interface AttachmentItem {
  kind: 'word' | 'picture' | 'pdf';
  fileName: string;
  size: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  mine: boolean;
  senderName?: string;
  senderInitials?: string;
  senderAvatar?: AvatarKind;
  time: string;
  text: string;
  seen?: boolean;
  attachment?: AttachmentItem;
  reactions?: string[];
}

export interface MemberItem {
  id: string;
  name: string;
  role: string;
  initials: string;
  avatarKind: AvatarKind;
}

export interface SharedFileItem {
  id: string;
  kind: 'word' | 'picture' | 'pdf';
  fileName: string;
  meta: string;
}

export const initialConversations: ConversationItem[] = [
  {
    id: 'cntt',
    name: 'Khoa Công nghệ thông tin',
    preview: 'Trần Minh: Đã cập nhật kế hoạch ...',
    time: '10:24',
    isGroup: true,
    avatarKind: 'users',
    pinned: true,
    memberCount: 25,
    description:
      'Trao đổi công việc, thông báo và phối hợp hoạt động của Khoa Công nghệ thông tin – Đại học Giao thông vận tải TP. Hồ Chí Minh (UTH).',
  },
  {
    id: 'daotao',
    name: 'Phòng Đào tạo',
    preview: 'Thông báo: Lịch đăng ký học p...',
    time: '09:18',
    isGroup: true,
    avatarKind: 'grad',
    unread: 2,
    memberCount: 18,
    description: 'Kênh thông báo học vụ, đăng ký học phần và lịch thi của Phòng Đào tạo UTH.',
  },
  {
    id: 'mai',
    name: 'Nguyễn Thị Mai',
    preview: 'Dạ em đã gửi báo cáo rồi ạ.',
    time: '08:56',
    isGroup: false,
    avatarKind: 'person-pink',
    initials: 'TM',
  },
  {
    id: 'nckh',
    name: 'Nhóm NCKH sinh viên',
    preview: 'Lê Hoàng: Mời các bạn tham gi...',
    time: 'Hôm qua',
    isGroup: true,
    avatarKind: 'users',
    memberCount: 14,
    description: 'Nhóm trao đổi đề tài nghiên cứu khoa học sinh viên năm học mới.',
  },
  {
    id: 'bcn',
    name: 'Ban Chủ nhiệm Khoa',
    preview: 'Cuộc họp chiều nay lúc 14:00 ...',
    time: 'Hôm qua',
    isGroup: true,
    avatarKind: 'users',
    memberCount: 9,
    description: 'Kênh điều phối nội bộ Ban Chủ nhiệm Khoa.',
  },
  {
    id: 'bao',
    name: 'Trần Quốc Bảo',
    preview: 'Cảm ơn thầy!',
    time: 'Th 4',
    isGroup: false,
    avatarKind: 'person-blue',
    initials: 'QB',
  },
  {
    id: 'clb',
    name: 'CLB Lập trình UTH',
    preview: 'Sự kiện “UTH Code Camp 202...”',
    time: 'Th 4',
    isGroup: true,
    avatarKind: 'users',
    memberCount: 64,
    description: 'Câu lạc bộ học thuật lập trình của sinh viên UTH.',
  },
  {
    id: 'ctsv',
    name: 'Phòng Công tác SV',
    preview: 'V/v triển khai học bổng học kỳ ...',
    time: 'Th 3',
    isGroup: true,
    avatarKind: 'megaphone',
    memberCount: 12,
    description: 'Thông báo học bổng, rèn luyện và hoạt động sinh viên.',
  },
];

export const initialMessages: Record<string, ChatMessage[]> = {
  cntt: [
    {
      id: 'm1',
      conversationId: 'cntt',
      mine: false,
      senderName: 'Trần Minh',
      senderInitials: 'TM',
      senderAvatar: 'person-teal',
      time: '09:02',
      text: 'Chào cả khoa, em gửi kế hoạch tổ chức\nHội thảo Khoa học sinh viên học kỳ II.\nMọi người xem và góp ý giúp em nhé.',
      attachment: {
        kind: 'word',
        fileName: 'Ke_hoach_Hoi_thao_SV.docx',
        size: '452 KB',
      },
      reactions: ['👍 5', '❤️ 2'],
    },
    {
      id: 'm2',
      conversationId: 'cntt',
      mine: false,
      senderName: 'Nguyễn Thị Mai',
      senderInitials: 'NM',
      senderAvatar: 'person-pink',
      time: '09:15',
      text: 'Kế hoạch rất chi tiết ạ. Em đề xuất bổ sung\nthêm phần truyền thông trên các kênh của Khoa.',
    },
    {
      id: 'm3',
      conversationId: 'cntt',
      mine: true,
      time: '09:27',
      seen: true,
      text: 'Cảm ơn Mai. Anh Minh cho em xin file poster\ndự kiến (nếu có) để bên truyền thông chuẩn bị\nsớm nhé ạ.',
    },
    {
      id: 'm4',
      conversationId: 'cntt',
      mine: false,
      senderName: 'Trần Minh',
      senderInitials: 'TM',
      senderAvatar: 'person-teal',
      time: '10:24',
      text: 'Mình đã cập nhật kế hoạch (phiên bản mới) và\nbổ sung file poster dự kiến. Mọi người xem lại giúp nhé.',
      attachment: {
        kind: 'picture',
        fileName: 'Poster_Hoi_thao_SV.png',
        size: '1,8 MB',
      },
      reactions: ['👍 3'],
    },
  ],
  daotao: [
    {
      id: 'm5',
      conversationId: 'daotao',
      mine: false,
      senderName: 'Phòng Đào tạo',
      senderInitials: 'ĐT',
      senderAvatar: 'grad',
      time: '09:18',
      text: 'Thông báo: Lịch đăng ký học phần học kỳ tới mở từ 08:00 thứ Hai tuần sau.',
    },
  ],
  mai: [
    {
      id: 'm6',
      conversationId: 'mai',
      mine: false,
      senderName: 'Nguyễn Thị Mai',
      senderInitials: 'NM',
      senderAvatar: 'person-pink',
      time: '08:56',
      text: 'Dạ em đã gửi báo cáo rồi ạ.',
    },
  ],
};

export const initialMembers: MemberItem[] = [
  { id: 'u1', name: 'Trần Minh', role: 'Trưởng khoa', initials: 'TM', avatarKind: 'person-teal' },
  { id: 'u2', name: 'Nguyễn Thị Mai', role: 'Giảng viên', initials: 'NM', avatarKind: 'person-pink' },
  { id: 'u3', name: 'Lê Hoàng', role: 'Giảng viên', initials: 'LH', avatarKind: 'person-amber' },
];

export const sharedFiles: SharedFileItem[] = [
  { id: 'f1', kind: 'word', fileName: 'Ke_hoach_Hoi_thao_SV.docx', meta: '452 KB · Hôm nay, 09:02' },
  { id: 'f2', kind: 'picture', fileName: 'Poster_Hoi_thao_SV.png', meta: '1,8 MB · Hôm nay, 10:24' },
  { id: 'f3', kind: 'pdf', fileName: 'Tai_lieu_tham_khao.pdf', meta: '3,1 MB · Hôm qua, 16:40' },
];
