export type FeatureIconName = 'MessageCircle' | 'Phone' | 'FolderOpen' | 'Bell';
export type SocialIconName = 'Youtube' | 'Facebook' | 'Globe';

export interface NavItem {
  label: string;
  href: string;
}

export interface HeroData {
  headlineStart: string;
  headlineEmphasis: string;
  headlineEnd: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  imageLabel: string;
}

export interface FeatureItem {
  id: string;
  icon: FeatureIconName;
  title: string;
  description: string;
}

export interface FeaturesData {
  badge: string;
  title: string;
  imageLabel: string;
  items: FeatureItem[];
}

export interface StatItemData {
  id: string;
  value: number;
  label: string;
  suffix?: string;
}

export interface StatsData {
  title: string;
  description: string;
  items: StatItemData[];
}

export interface StepItem {
  step: number;
  title: string;
  description: string;
}

export interface HowItWorksData {
  badge: string;
  title: string;
  steps: StepItem[];
}

export interface CommunityData {
  badge: string;
  title: string;
  description: string;
  cta: { label: string; href: string };
  imageLabel: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface FaqData {
  badge: string;
  title: string;
  items: FaqItem[];
}

export interface DownloadCtaData {
  badge: string;
  title: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  imageLabel: string;
}

export interface FooterData {
  slogan: string;
  description: string;
  quickLinksTitle: string;
  quickLinks: NavItem[];
  supportTitle: string;
  supportLinks: NavItem[];
  socials: Array<{ label: string; href: string; icon: SocialIconName }>;
  copyright: string;
}

export interface SiteContent {
  brandName: string;
  universityName: string;
  headerCta: { label: string; href: string };
  navItems: NavItem[];
  hero: HeroData;
  features: FeaturesData;
  stats: StatsData;
  howItWorks: HowItWorksData;
  community: CommunityData;
  faq: FaqData;
  downloadCta: DownloadCtaData;
  footer: FooterData;
}

export const siteContent: SiteContent = {
  brandName: 'UTH CHAT',
  universityName: 'Trường Đại học Giao thông vận tải TP.HCM',
  headerCta: {
    label: 'Tải ứng dụng APK',
    href: '/#tai-ung-dung',
  },
  navItems: [
    { label: 'Câu chuyện', href: '/#cau-chuyen' },
    { label: 'Tính năng', href: '/#tinh-nang' },
    { label: 'Cách hoạt động', href: '/#cach-hoat-dong' },
    { label: 'Cộng đồng', href: '/#cong-dong' },
  ],
  hero: {
    headlineStart: 'Kết nối dễ dàng. Học tập ',
    headlineEmphasis: 'hiệu quả',
    headlineEnd: '.',
    description:
      'Nền tảng nhắn tin, gọi nhóm và cộng tác nội bộ dành riêng cho sinh viên, giảng viên và cán bộ nhân viên Trường Đại học Giao thông vận tải TP.HCM (UTH).',
    primaryCta: { label: 'Tải ứng dụng APK', href: '/#tai-ung-dung' },
    secondaryCta: { label: 'Khám phá UTH-CHAT', href: '/#tinh-nang' },
    imageLabel: 'Ảnh nhóm sinh viên UTH đang học tập và trao đổi',
  },
  features: {
    badge: 'Tất cả trong một',
    title: 'Nhắn tin, gọi nhóm, chia sẻ dễ dàng',
    imageLabel: 'Ảnh giao diện UTH-CHAT trên điện thoại',
    items: [
      {
        id: 'messaging',
        icon: 'MessageCircle',
        title: 'Nhắn tin cá nhân & nhóm',
        description:
          'Trao đổi tức thời theo lớp học phần, câu lạc bộ, nhóm đồ án và phòng ban với trạng thái đã xem rõ ràng.',
      },
      {
        id: 'calls',
        icon: 'Phone',
        title: 'Gọi thoại & video',
        description:
          'Họp nhóm, trao đổi trực tuyến cùng giảng viên và bạn học với chất lượng âm thanh, hình ảnh ổn định.',
      },
      {
        id: 'files',
        icon: 'FolderOpen',
        title: 'Chia sẻ tài liệu',
        description:
          'Gửi bài giảng, báo cáo, tệp đính kèm học tập nhanh chóng và lưu trữ gọn gàng theo từng cuộc hội thoại.',
      },
      {
        id: 'notifications',
        icon: 'Bell',
        title: 'Thông báo tức thì',
        description:
          'Không bỏ lỡ lịch học, nhắc nhở deadline, thông báo từ khoa viện và tin nhắn quan trọng từ giảng viên.',
      },
    ],
  },
  stats: {
    title: 'Từ kết nối nhỏ đến cộng đồng UTH',
    description:
      'Mỗi cuộc trò chuyện giúp sinh viên, giảng viên và các đơn vị phối hợp nhịp nhàng hơn trong học tập và công việc.',
    // TODO: Thay thế các số liệu mẫu bên dưới bằng số liệu thống kê thực tế từ hệ thống UTH.
    items: [
      { id: 'students', value: 12000, label: 'Sinh viên', suffix: '+' },
      { id: 'staff', value: 800, label: 'Giảng viên & Nhân viên', suffix: '+' },
      { id: 'units', value: 45, label: 'Đơn vị / Khoa / Viện' },
      { id: 'daily-active', value: 3000, label: 'Hoạt động mỗi ngày', suffix: '+' },
    ],
  },
  howItWorks: {
    badge: 'Đơn giản & nhanh chóng',
    title: 'Bắt đầu chỉ với 3 bước',
    steps: [
      {
        step: 1,
        title: 'Tải ứng dụng',
        description:
          'Tải file cài đặt APK dành cho Android hoặc truy cập phiên bản web trực tiếp trên trình duyệt.',
      },
      {
        step: 2,
        title: 'Đăng nhập',
        description:
          'Sử dụng tài khoản UTH (mã số sinh viên hoặc tài khoản cán bộ, giảng viên) để xác thực.',
      },
      {
        step: 3,
        title: 'Kết nối và khám phá',
        description:
          'Tham gia nhóm lớp, trao đổi bài tập, chia sẻ tài liệu và gọi nhóm cùng cộng đồng UTH.',
      },
    ],
  },
  community: {
    badge: 'Cộng đồng UTH',
    title: 'Cùng UTH-CHAT, lan tỏa kết nối',
    description:
      'Từ giảng đường, phòng thí nghiệm đến các câu lạc bộ sinh viên, mọi thông tin được kết nối tập trung trong một không gian thống nhất.',
    cta: { label: 'Tham gia ngay', href: '/login' },
    imageLabel: 'Ảnh sinh viên và giảng viên UTH cộng tác cùng nhau',
  },
  faq: {
    badge: 'Giải đáp thắc mắc',
    title: 'Câu hỏi thường gặp',
    items: [
      {
        id: 'faq-1',
        question: 'Làm sao để tải và cài đặt UTH-CHAT trên Android?',
        answer:
          'Bạn nhấn nút "Tải ứng dụng APK" tại đầu trang hoặc mục Tải ứng dụng bên dưới để tải gói cài đặt về máy Android, sau đó mở file APK và cho phép cài đặt ứng dụng từ nguồn tin cậy.',
      },
      {
        id: 'faq-2',
        question: 'Đăng nhập bằng tài khoản UTH như thế nào?',
        answer:
          'Tại màn hình đăng nhập, sinh viên chọn tab Sinh viên và nhập mã số sinh viên cùng mật khẩu; giảng viên và nhân viên sử dụng tài khoản nội bộ được cấp để đăng nhập.',
      },
      {
        id: 'faq-3',
        question: 'Có thể gửi file dung lượng lớn không?',
        answer:
          'UTH-CHAT hỗ trợ chia sẻ tài liệu học tập, bài giảng, hình ảnh và tệp đính kèm theo từng cuộc trò chuyện hoặc nhóm lớp học phần, giúp bạn tra cứu lại dễ dàng.',
      },
      {
        id: 'faq-4',
        question: 'UTH-CHAT có hoạt động trên mạng nội bộ của trường không?',
        answer:
          'Có. Hệ thống được thiết kế để sinh viên, giảng viên và cán bộ nhân viên có thể kết nối thuận tiện cả trên mạng nội bộ của trường lẫn khi truy cập từ bên ngoài.',
      },
    ],
  },
  downloadCta: {
    badge: 'Sẵn sàng trải nghiệm',
    title: 'Tải ngay UTH-CHAT',
    description:
      'Cài đặt ứng dụng trên thiết bị Android hoặc đăng nhập trên nền tảng web để kết nối cùng bạn bè và giảng viên UTH ngay hôm nay.',
    primaryCta: { label: 'Tải ứng dụng APK', href: '#tai-ung-dung' },
    secondaryCta: { label: 'Đăng nhập Web', href: '/login' },
    imageLabel: 'Ảnh minh họa ứng dụng UTH-CHAT trên điện thoại',
  },
  footer: {
    slogan: 'Kết nối hôm nay. Vững bước ngày mai.',
    description:
      'Nền tảng nhắn tin và cộng tác nội bộ dành cho Trường Đại học Giao thông vận tải TP.HCM (UTH).',
    quickLinksTitle: 'Liên kết nhanh',
    quickLinks: [
      { label: 'Tính năng', href: '/#tinh-nang' },
      { label: 'Cách hoạt động', href: '/#cach-hoat-dong' },
      { label: 'Cộng đồng', href: '/#cong-dong' },
      { label: 'Câu hỏi thường gặp', href: '/#faq' },
    ],
    supportTitle: 'Hỗ trợ',
    supportLinks: [
      { label: 'Tải ứng dụng APK', href: '/#tai-ung-dung' },
      { label: 'Đăng nhập hệ thống', href: '/login' },
    ],
    socials: [
      { label: 'YouTube UTH', href: 'https://www.youtube.com', icon: 'Youtube' },
      { label: 'Facebook UTH', href: 'https://www.facebook.com', icon: 'Facebook' },
      { label: 'Cổng thông tin UTH', href: 'https://portal.ut.edu.vn/', icon: 'Globe' },
    ],
    copyright: '© 2026 UTH CHAT — Trường Đại học Giao thông vận tải TP.HCM.',
  },
};
