export type AvatarKind =
  | 'users'
  | 'grad'
  | 'megaphone'
  | 'person-teal'
  | 'person-pink'
  | 'person-blue'
  | 'person-amber';

export type UserStatus = 'online' | 'busy' | 'offline';
export type GroupRole = 'OWNER' | 'MEMBER';

export interface DirectoryUser {
  id: string;
  name: string;
  studentCode: string;
  email: string;
  department: string;
  title: string;
  status: UserStatus;
  initials: string;
  avatarKind: AvatarKind;
}

export interface ConversationItem {
  id: string;
  name: string;
  preview: string;
  time: string;
  isGroup: boolean;
  avatarKind: AvatarKind;
  avatarUrl?: string;
  initials?: string;
  directUserId?: string;
  pinned?: boolean;
  unread?: number;
  memberCount?: number;
  description?: string;
  inviteCode?: string;
}

export type AttachmentKind = 'word' | 'picture' | 'pdf' | 'video' | 'audio' | 'file';

export interface AttachmentItem {
  attachmentId?: string;
  kind: AttachmentKind;
  fileName: string;
  size: string;
  previewUrl?: string;
  file?: File;
}

export interface MessageReaction {
  emoji: string;
  userId: string;
  userName: string;
  userInitials: string;
  userAvatar: AvatarKind;
}

export const POPULAR_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'] as const;
export const EXTENDED_REACTION_EMOJIS = [
  '🔥',
  '🎉',
  '👏',
  '🙏',
  '💯',
  '😍',
  '🤔',
  '👀',
  '✅',
  '🤝',
] as const;

export interface MessageReplyRef {
  messageId: string;
  senderName: string;
  text: string;
  attachmentName?: string;
}

/** Trạng thái gửi của tin trong phòng thật. Phòng giả không dùng. */
export type MessageDelivery =
  | { state: 'sending' }
  | { state: 'sent' }
  | { state: 'failed'; reason: string; retryable: boolean };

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
  delivery?: MessageDelivery;
  /** Giờ gửi dạng ISO, chỉ có ở phòng thật. Phòng giả chỉ có `time`. */
  sentAt?: string;
  /** Số thứ tự do backend cấp, chỉ có khi tin đã được đọc từ lịch sử. */
  seq?: string;
  attachment?: AttachmentItem;
  reactions?: string[];
  reactionDetails?: MessageReaction[];
  replyTo?: MessageReplyRef;
  recalled?: boolean;
  deletedForUserIds?: string[];
  pinnedBy?: { userId: string; userName: string };
  forwarded?: boolean;
  groupEvent?: GroupMembershipEvent;
}

interface GroupEventPerson {
  userId: string;
  name: string;
}

export type GroupMembershipEvent = {
  member: GroupEventPerson;
  occurredAt: string;
} & (
  | { type: 'member-added' | 'member-removed'; actor: GroupEventPerson }
  | { type: 'invite-joined' | 'member-left' }
  | { type: 'owner-transferred'; actor: GroupEventPerson }
);

export interface MemberItem {
  id: string;
  userId: string;
  name: string;
  role: string;
  groupRole: GroupRole;
  department?: string;
  email?: string;
  initials: string;
  avatarKind: AvatarKind;
}

export interface SharedFileItem {
  id: string;
  kind: AttachmentKind;
  fileName: string;
  meta: string;
  downloadUrl?: string;
  /** Id tệp trên backend, chỉ có ở phòng thật. Nội dung phải tải kèm token. */
  attachmentId?: string;
}

export const CURRENT_USER_ID = 'u-me';

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  online: 'Đang hoạt động',
  busy: 'Đang bận',
  offline: 'Ngoại tuyến',
};

export const directoryUsers: DirectoryUser[] = [
  {
    id: 'u-mai',
    name: 'Nguyễn Thị Mai',
    studentCode: '2251120145',
    email: 'mai.nt@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Giảng viên',
    status: 'online',
    initials: 'TM',
    avatarKind: 'person-pink',
  },
  {
    id: 'u-bao',
    name: 'Trần Quốc Bảo',
    studentCode: '2251120089',
    email: 'bao.tq@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Sinh viên K22',
    status: 'online',
    initials: 'QB',
    avatarKind: 'person-blue',
  },
  {
    id: 'u-minh',
    name: 'Trần Minh',
    studentCode: 'GV-CNTT-01',
    email: 'minh.t@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Trưởng khoa',
    status: 'online',
    initials: 'TM',
    avatarKind: 'person-teal',
  },
  {
    id: 'u-hoang',
    name: 'Lê Hoàng',
    studentCode: 'GV-CNTT-08',
    email: 'hoang.l@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Giảng viên',
    status: 'busy',
    initials: 'LH',
    avatarKind: 'person-amber',
  },
  {
    id: 'u-lan',
    name: 'Phạm Ngọc Lan',
    studentCode: '2351120214',
    email: 'lan.pn@ut.edu.vn',
    department: 'Viện Hàng hải',
    title: 'Sinh viên K23',
    status: 'online',
    initials: 'NL',
    avatarKind: 'person-pink',
  },
  {
    id: 'u-khang',
    name: 'Võ Gia Khang',
    studentCode: '2251120311',
    email: 'khang.vg@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Sinh viên K22',
    status: 'online',
    initials: 'GK',
    avatarKind: 'person-teal',
  },
  {
    id: 'u-thao',
    name: 'Đặng Phương Thảo',
    studentCode: '2351040092',
    email: 'thao.dp@ut.edu.vn',
    department: 'Khoa Kinh tế vận tải',
    title: 'Sinh viên K23',
    status: 'busy',
    initials: 'PT',
    avatarKind: 'person-amber',
  },
  {
    id: 'u-nam',
    name: 'Huỳnh Hải Nam',
    studentCode: '2151120047',
    email: 'nam.hh@ut.edu.vn',
    department: 'CLB Lập trình UTH',
    title: 'Sinh viên K21',
    status: 'offline',
    initials: 'HN',
    avatarKind: 'person-blue',
  },
  {
    id: 'u-vy',
    name: 'Lý Thảo Vy',
    studentCode: 'CB-DT-04',
    email: 'vy.lt@ut.edu.vn',
    department: 'Phòng Đào tạo',
    title: 'Chuyên viên học vụ',
    status: 'online',
    initials: 'TV',
    avatarKind: 'person-pink',
  },
  {
    id: 'u-duc',
    name: 'Nguyễn Anh Đức',
    studentCode: '2251120178',
    email: 'duc.na@ut.edu.vn',
    department: 'Khoa Công nghệ thông tin',
    title: 'Sinh viên K22',
    status: 'offline',
    initials: 'AĐ',
    avatarKind: 'person-teal',
  },
];

export const initialConversations: ConversationItem[] = [
  {
    id: 'cntt',
    name: 'Khoa Công nghệ thông tin',
    preview: 'Trần Minh: Đã cập nhật kế hoạch ...',
    time: '10:24',
    isGroup: true,
    avatarKind: 'users',
    pinned: true,
    memberCount: 4,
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
    memberCount: 3,
    description: 'Kênh thông báo học vụ, đăng ký học phần và lịch thi của Phòng Đào tạo UTH.',
  },
  {
    id: 'mai',
    name: 'Nguyễn Thị Mai',
    preview: 'Dạ em đã gửi báo cáo rồi ạ.',
    time: '08:56',
    isGroup: false,
    directUserId: 'u-mai',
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
    memberCount: 3,
    description: 'Nhóm trao đổi đề tài nghiên cứu khoa học sinh viên năm học mới.',
  },
  {
    id: 'bcn',
    name: 'Ban Chủ nhiệm Khoa',
    preview: 'Cuộc họp chiều nay lúc 14:00 ...',
    time: 'Hôm qua',
    isGroup: true,
    avatarKind: 'users',
    memberCount: 3,
    description: 'Kênh điều phối nội bộ Ban Chủ nhiệm Khoa.',
  },
  {
    id: 'bao',
    name: 'Trần Quốc Bảo',
    preview: 'Cảm ơn thầy!',
    time: 'Th 4',
    isGroup: false,
    directUserId: 'u-bao',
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
    memberCount: 3,
    description: 'Câu lạc bộ học thuật lập trình của sinh viên UTH.',
  },
  {
    id: 'ctsv',
    name: 'Phòng Công tác SV',
    preview: 'V/v triển khai học bổng học kỳ ...',
    time: 'Th 3',
    isGroup: true,
    avatarKind: 'megaphone',
    memberCount: 2,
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
      reactions: ['❤️ 3', '👍 2'],
      reactionDetails: [
        {
          emoji: '❤️',
          userId: 'u-mai',
          userName: 'Nguyễn Thị Mai',
          userInitials: 'TM',
          userAvatar: 'person-pink',
        },
        {
          emoji: '❤️',
          userId: 'u-hoang',
          userName: 'Lê Hoàng',
          userInitials: 'LH',
          userAvatar: 'person-amber',
        },
        {
          emoji: '❤️',
          userId: 'u-bao',
          userName: 'Trần Quốc Bảo',
          userInitials: 'QB',
          userAvatar: 'person-blue',
        },
        {
          emoji: '👍',
          userId: CURRENT_USER_ID,
          userName: 'Bạn',
          userInitials: 'NA',
          userAvatar: 'person-teal',
        },
        {
          emoji: '👍',
          userId: 'u-lan',
          userName: 'Phạm Ngọc Lan',
          userInitials: 'NL',
          userAvatar: 'person-pink',
        },
      ],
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
      reactionDetails: [
        {
          emoji: '❤️',
          userId: 'u-minh',
          userName: 'Trần Minh',
          userInitials: 'TM',
          userAvatar: 'person-teal',
        },
      ],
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
        previewUrl:
          "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230b5a43'/%3E%3Cstop offset='100%25' stop-color='%2308493a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='640' height='360' fill='url(%23g)'/%3E%3Ccircle cx='540' cy='70' r='90' fill='%238fd8b5' fill-opacity='0.22'/%3E%3Ccircle cx='90' cy='310' r='110' fill='%23d7efe3' fill-opacity='0.14'/%3E%3Ctext x='48' y='110' fill='%238fd8b5' font-family='sans-serif' font-size='20' font-weight='700'%3EUTH %C2%B7 KHOA C%C3%94NG NGH%E1%BB%86 TH%C3%94NG TIN%3C/text%3E%3Ctext x='48' y='175' fill='%23ffffff' font-family='sans-serif' font-size='34' font-weight='700'%3EH%E1%BB%98I TH%E1%BA%A2O KHOA H%E1%BB%8CC%3C/text%3E%3Ctext x='48' y='220' fill='%23d7efe3' font-family='sans-serif' font-size='28' font-weight='600'%3ESINH VI%C3%8AN H%E1%BB%8CC K%E1%BB%B2 II%3C/text%3E%3Crect x='48' y='258' width='220' height='42' rx='21' fill='%23d7efe3'/%3E%3Ctext x='78' y='285' fill='%2308493a' font-family='sans-serif' font-size='16' font-weight='700'%3EPoster d%E1%BB%B1 ki%E1%BA%BFn 2026%3C/text%3E%3C/svg%3E",
      },
      reactions: ['👍 2'],
      reactionDetails: [
        {
          emoji: '👍',
          userId: 'u-khang',
          userName: 'Võ Gia Khang',
          userInitials: 'GK',
          userAvatar: 'person-teal',
        },
        {
          emoji: '👍',
          userId: 'u-vy',
          userName: 'Lý Thảo Vy',
          userInitials: 'TV',
          userAvatar: 'person-pink',
        },
      ],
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
  bao: [
    {
      id: 'm7',
      conversationId: 'bao',
      mine: false,
      senderName: 'Trần Quốc Bảo',
      senderInitials: 'QB',
      senderAvatar: 'person-blue',
      time: 'Th 4',
      text: 'Cảm ơn thầy!',
    },
  ],
};

export const initialMembersByConv: Record<string, MemberItem[]> = {
  cntt: [
    {
      id: 'cntt-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Chủ nhóm',
      groupRole: 'OWNER',
      department: 'Khoa Công nghệ thông tin',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
    {
      id: 'cntt-u1',
      userId: 'u-minh',
      name: 'Trần Minh',
      role: 'Trưởng khoa',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'minh.t@ut.edu.vn',
      initials: 'TM',
      avatarKind: 'person-teal',
    },
    {
      id: 'cntt-u2',
      userId: 'u-mai',
      name: 'Nguyễn Thị Mai',
      role: 'Giảng viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'mai.nt@ut.edu.vn',
      initials: 'NM',
      avatarKind: 'person-pink',
    },
    {
      id: 'cntt-u3',
      userId: 'u-hoang',
      name: 'Lê Hoàng',
      role: 'Giảng viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'hoang.l@ut.edu.vn',
      initials: 'LH',
      avatarKind: 'person-amber',
    },
  ],
  daotao: [
    {
      id: 'dt-u1',
      userId: 'u-vy',
      name: 'Lý Thảo Vy',
      role: 'Chuyên viên học vụ',
      groupRole: 'OWNER',
      department: 'Phòng Đào tạo',
      email: 'vy.lt@ut.edu.vn',
      initials: 'TV',
      avatarKind: 'person-pink',
    },
    {
      id: 'dt-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Thành viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
    {
      id: 'dt-u2',
      userId: 'u-bao',
      name: 'Trần Quốc Bảo',
      role: 'Sinh viên K22',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'bao.tq@ut.edu.vn',
      initials: 'QB',
      avatarKind: 'person-blue',
    },
  ],
  nckh: [
    {
      id: 'nckh-u1',
      userId: 'u-hoang',
      name: 'Lê Hoàng',
      role: 'Giảng viên hướng dẫn',
      groupRole: 'OWNER',
      department: 'Khoa Công nghệ thông tin',
      email: 'hoang.l@ut.edu.vn',
      initials: 'LH',
      avatarKind: 'person-amber',
    },
    {
      id: 'nckh-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Thành viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
    {
      id: 'nckh-u2',
      userId: 'u-khang',
      name: 'Võ Gia Khang',
      role: 'Sinh viên K22',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'khang.vg@ut.edu.vn',
      initials: 'GK',
      avatarKind: 'person-teal',
    },
  ],
  bcn: [
    {
      id: 'bcn-u1',
      userId: 'u-minh',
      name: 'Trần Minh',
      role: 'Trưởng khoa',
      groupRole: 'OWNER',
      department: 'Khoa Công nghệ thông tin',
      email: 'minh.t@ut.edu.vn',
      initials: 'TM',
      avatarKind: 'person-teal',
    },
    {
      id: 'bcn-u2',
      userId: 'u-mai',
      name: 'Nguyễn Thị Mai',
      role: 'Giảng viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'mai.nt@ut.edu.vn',
      initials: 'NM',
      avatarKind: 'person-pink',
    },
    {
      id: 'bcn-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Thành viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
  ],
  clb: [
    {
      id: 'clb-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Chủ nhóm',
      groupRole: 'OWNER',
      department: 'CLB Lập trình UTH',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
    {
      id: 'clb-u1',
      userId: 'u-nam',
      name: 'Huỳnh Hải Nam',
      role: 'Sinh viên K21',
      groupRole: 'MEMBER',
      department: 'CLB Lập trình UTH',
      email: 'nam.hh@ut.edu.vn',
      initials: 'HN',
      avatarKind: 'person-blue',
    },
    {
      id: 'clb-u2',
      userId: 'u-duc',
      name: 'Nguyễn Anh Đức',
      role: 'Sinh viên K22',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'duc.na@ut.edu.vn',
      initials: 'AĐ',
      avatarKind: 'person-teal',
    },
  ],
  ctsv: [
    {
      id: 'ctsv-u1',
      userId: 'u-vy',
      name: 'Lý Thảo Vy',
      role: 'Cán bộ',
      groupRole: 'OWNER',
      department: 'Phòng Công tác SV',
      email: 'vy.lt@ut.edu.vn',
      initials: 'TV',
      avatarKind: 'person-pink',
    },
    {
      id: 'ctsv-me',
      userId: CURRENT_USER_ID,
      name: 'Nguyễn Văn A (Bạn)',
      role: 'Thành viên',
      groupRole: 'MEMBER',
      department: 'Khoa Công nghệ thông tin',
      email: 'sv.uth@ut.edu.vn',
      initials: 'NA',
      avatarKind: 'person-teal',
    },
  ],
};

export const initialFilesByConv: Record<string, SharedFileItem[]> = {
  cntt: [
    { id: 'f1', kind: 'word', fileName: 'Ke_hoach_Hoi_thao_SV.docx', meta: '452 KB · Hôm nay, 09:02' },
    {
      id: 'f2',
      kind: 'picture',
      fileName: 'Poster_Hoi_thao_SV.png',
      meta: '1,8 MB · Hôm nay, 10:24',
      downloadUrl:
        "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='360' viewBox='0 0 640 360'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230b5a43'/%3E%3Cstop offset='100%25' stop-color='%2308493a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='640' height='360' fill='url(%23g)'/%3E%3Ccircle cx='540' cy='70' r='90' fill='%238fd8b5' fill-opacity='0.22'/%3E%3Ccircle cx='90' cy='310' r='110' fill='%23d7efe3' fill-opacity='0.14'/%3E%3Ctext x='48' y='110' fill='%238fd8b5' font-family='sans-serif' font-size='20' font-weight='700'%3EUTH %C2%B7 KHOA C%C3%94NG NGH%E1%BB%86 TH%C3%94NG TIN%3C/text%3E%3Ctext x='48' y='175' fill='%23ffffff' font-family='sans-serif' font-size='34' font-weight='700'%3EH%E1%BB%98I TH%E1%BA%A2O KHOA H%E1%BB%8CC%3C/text%3E%3Ctext x='48' y='220' fill='%23d7efe3' font-family='sans-serif' font-size='28' font-weight='600'%3ESINH VI%C3%8AN H%E1%BB%8CC K%E1%BB%B2 II%3C/text%3E%3Crect x='48' y='258' width='220' height='42' rx='21' fill='%23d7efe3'/%3E%3Ctext x='78' y='285' fill='%2308493a' font-family='sans-serif' font-size='16' font-weight='700'%3EPoster d%E1%BB%B1 ki%E1%BA%BFn 2026%3C/text%3E%3C/svg%3E",
    },
    { id: 'f3', kind: 'pdf', fileName: 'Tai_lieu_tham_khao.pdf', meta: '3,1 MB · Hôm qua, 16:40' },
  ],
  daotao: [
    { id: 'f4', kind: 'pdf', fileName: 'Lich_dang_ky_hoc_phan.pdf', meta: '820 KB · Hôm nay, 09:18' },
  ],
  mai: [
    { id: 'f5', kind: 'word', fileName: 'Bao_cao_thuc_tap.docx', meta: '610 KB · Hôm nay, 08:56' },
  ],
};
