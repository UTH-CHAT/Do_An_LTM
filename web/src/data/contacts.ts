export type ContactRole = 'Sinh viên' | 'Giảng viên' | 'Nhân viên';

export type FriendshipStatus = 'friend' | 'received' | 'sent' | 'blocked' | 'none';

export interface ContactPerson {
  id: string;
  fullName: string;
  role: ContactRole;
  department: string;
  email: string;
  studentId?: string; // 8 chữ số cho Sinh viên
  avatarColor: string;
  initials: string;
  online: boolean;
  verified: boolean;
  status: FriendshipStatus;
  requestNote?: string;
  requestTime?: string;
}

export const UTH_CONTACT_EMAIL_DOMAIN = '@uth.edu.vn';

export function validateUthContactEmail(rawInput: string): {
  valid: boolean;
  normalized: string;
  error: string | null;
} {
  const value = rawInput.trim();
  if (!value) {
    return {
      valid: false,
      normalized: '',
      error: 'Vui lòng nhập email trường có đuôi @uth.edu.vn.',
    };
  }

  // Phát hiện số điện thoại (chỉ gồm số, khoảng trắng, dấu +, -, .)
  if (/^[+\d][\d\s.-]{6,}$/.test(value)) {
    return {
      valid: false,
      normalized: value,
      error:
        'Không hỗ trợ tìm kiếm bằng số điện thoại. Vui lòng nhập email trường đuôi @uth.edu.vn.',
    };
  }

  const lower = value.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) {
    return {
      valid: false,
      normalized: lower,
      error: 'Địa chỉ email không hợp lệ. Ví dụ: an.nm@uth.edu.vn.',
    };
  }

  if (!lower.endsWith(UTH_CONTACT_EMAIL_DOMAIN)) {
    return {
      valid: false,
      normalized: lower,
      error: 'Chỉ hỗ trợ tìm kiếm bằng email trường có đuôi @uth.edu.vn.',
    };
  }

  return { valid: true, normalized: lower, error: null };
}

/**
 * Lấy TÊN (từ cuối cùng) của người Việt để sắp xếp và phân nhóm chữ cái A-Z.
 * Bỏ qua học vị "ThS.", "TS." khi so sánh.
 */
export function getVietnameseFirstName(fullName: string): string {
  const cleaned = fullName.replace(/^(ThS\.|TS\.)\s*/i, '').trim();
  const parts = cleaned.split(/\s+/);
  return parts[parts.length - 1] ?? cleaned;
}

export function getNameGroupLetter(fullName: string): string {
  const firstName = getVietnameseFirstName(fullName);
  const firstChar = firstName.charAt(0).toUpperCase();
  if (!firstChar) return '#';
  if (firstChar === 'Đ') return 'Đ';
  const normalized = firstChar
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  return /^[A-Z]$/.test(normalized) ? normalized : '#';
}

export const vietnameseCollator = new Intl.Collator('vi', { sensitivity: 'base' });

export const INCOMING_SIMULATED_CONTACT_ID = 'ct-12';

export const initialContacts: ContactPerson[] = [
  // === ĐÃ LÀ BẠN (7 người) ===
  {
    id: 'ct-01',
    fullName: 'Nguyễn Minh Anh',
    role: 'Sinh viên',
    department: 'Khoa Công nghệ thông tin',
    email: 'anh.nm22511201@uth.edu.vn',
    studentId: '22511201',
    avatarColor: '#0B8578',
    initials: 'MA',
    online: true,
    verified: true,
    status: 'friend',
  },
  {
    id: 'ct-02',
    fullName: 'ThS. Trần Quốc Bảo',
    role: 'Giảng viên',
    department: 'Khoa Công nghệ thông tin',
    email: 'bao.tq@uth.edu.vn',
    avatarColor: '#056A60',
    initials: 'QB',
    online: true,
    verified: true,
    status: 'friend',
  },
  {
    id: 'ct-03',
    fullName: 'Lê Hoàng Dũng',
    role: 'Sinh viên',
    department: 'Viện Cơ khí',
    email: 'dung.lh22510418@uth.edu.vn',
    studentId: '22510418',
    avatarColor: '#1E6F7A',
    initials: 'HD',
    online: false,
    verified: true,
    status: 'friend',
  },
  {
    id: 'ct-04',
    fullName: 'TS. Phạm Thị Thu Hà',
    role: 'Giảng viên',
    department: 'Khoa Kinh tế vận tải',
    email: 'ha.ptt@uth.edu.vn',
    avatarColor: '#2B6E5C',
    initials: 'TH',
    online: true,
    verified: true,
    status: 'friend',
  },
  {
    id: 'ct-05',
    fullName: 'Võ Ngọc Linh',
    role: 'Nhân viên',
    department: 'Phòng Đào tạo',
    email: 'linh.vn@uth.edu.vn',
    avatarColor: '#3D6B7E',
    initials: 'NL',
    online: true,
    verified: true,
    status: 'friend',
  },
  {
    id: 'ct-06',
    fullName: 'Đặng Nhật Minh',
    role: 'Sinh viên',
    department: 'Khoa Điện – Điện tử viễn thông',
    email: 'minh.dn23511809@uth.edu.vn',
    studentId: '23511809',
    avatarColor: '#0F766E',
    initials: 'NM',
    online: false,
    verified: false,
    status: 'friend',
  },
  {
    id: 'ct-07',
    fullName: 'Bùi Thanh Thảo',
    role: 'Nhân viên',
    department: 'Phòng Công tác sinh viên',
    email: 'thao.bt@uth.edu.vn',
    avatarColor: '#2E7D6B',
    initials: 'TT',
    online: true,
    verified: true,
    status: 'friend',
  },

  // === LỜI MỜI ĐÃ NHẬN (2 người) ===
  {
    id: 'ct-08',
    fullName: 'Huỳnh Gia Khang',
    role: 'Sinh viên',
    department: 'Khoa Công nghệ thông tin',
    email: 'khang.hg23511245@uth.edu.vn',
    studentId: '23511245',
    avatarColor: '#0B7A75',
    initials: 'GK',
    online: true,
    verified: true,
    status: 'received',
    requestNote: 'Chào bạn, mình học chung lớp Lập trình mạng chiều thứ 4 nhé.',
    requestTime: '10 phút trước',
  },
  {
    id: 'ct-09',
    fullName: 'ThS. Ngô Hoàng Nam',
    role: 'Giảng viên',
    department: 'Khoa Công trình giao thông',
    email: 'nam.nh@uth.edu.vn',
    avatarColor: '#145E55',
    initials: 'HN',
    online: false,
    verified: true,
    status: 'received',
    requestNote: 'Thầy gửi lời mời kết bạn để trao đổi lịch hướng dẫn đồ án.',
    requestTime: 'Hôm nay, 09:15',
  },

  // === LỜI MỜI ĐÃ GỬI (2 người) ===
  {
    id: 'ct-10',
    fullName: 'Đỗ Phương Vy',
    role: 'Sinh viên',
    department: 'Khoa Kinh tế vận tải',
    email: 'vy.dp22510932@uth.edu.vn',
    studentId: '22510932',
    avatarColor: '#2C7A7B',
    initials: 'PV',
    online: true,
    verified: false,
    status: 'sent',
    requestTime: 'Hôm qua',
  },
  {
    id: 'ct-11',
    fullName: 'Phan Hữu Trí',
    role: 'Nhân viên',
    department: 'Thư viện UTH',
    email: 'tri.ph@uth.edu.vn',
    avatarColor: '#3B6E68',
    initials: 'HT',
    online: false,
    verified: true,
    status: 'sent',
    requestTime: '2 ngày trước',
  },

  // === CHƯA KẾT BẠN (4 người — ct-12 sẽ tự gửi lời mời giả lập sau 5 giây) ===
  {
    id: 'ct-12',
    fullName: 'Phạm Gia Huy',
    role: 'Sinh viên',
    department: 'Khoa Công nghệ thông tin',
    email: 'huy.pg23511277@uth.edu.vn',
    studentId: '23511277',
    avatarColor: '#0A7B6E',
    initials: 'GH',
    online: true,
    verified: true,
    status: 'none',
    requestNote: 'Mình ở cùng nhóm 2 môn Lập trình mạng, kết bạn để trao đổi bài nhé!',
    requestTime: 'Vừa xong',
  },
  {
    id: 'ct-13',
    fullName: 'TS. Nguyễn Văn Khoa',
    role: 'Giảng viên',
    department: 'Viện Hàng hải',
    email: 'khoa.nv@uth.edu.vn',
    avatarColor: '#056A60',
    initials: 'VK',
    online: true,
    verified: true,
    status: 'none',
  },
  {
    id: 'ct-14',
    fullName: 'Trương Mỹ Duyên',
    role: 'Sinh viên',
    department: 'Khoa Công nghệ thông tin',
    email: 'duyen.tm24511215@uth.edu.vn',
    studentId: '24511215',
    avatarColor: '#1B7F79',
    initials: 'MD',
    online: true,
    verified: true,
    status: 'none',
  },
  {
    id: 'ct-15',
    fullName: 'Lý Quang Vinh',
    role: 'Sinh viên',
    department: 'Khoa Điện – Điện tử viễn thông',
    email: 'vinh.lq22511864@uth.edu.vn',
    studentId: '22511864',
    avatarColor: '#28666E',
    initials: 'QV',
    online: false,
    verified: false,
    status: 'none',
  },
];
