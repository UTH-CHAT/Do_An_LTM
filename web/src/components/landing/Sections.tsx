import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header, Trigger, Content } from '@radix-ui/react-accordion';
import { Accordion, AccordionItem } from '@/components/ui/accordion';
import { siteContent } from '@/data/site';
import { validateUthContactEmail } from '@/data/contacts';
import { Destination, Icon, Label } from './shared';

const features = [
  ['Trò chuyện theo nhóm', 'Gom bạn cùng lớp vào một nhóm, chia việc làm đồ án và chốt lịch gặp sau giờ học.', 'chat'],
  ['Gọi video trực tiếp', siteContent.features.items[1].description, 'video'],
  ['Chia sẻ tài liệu', siteContent.features.items[2].description, 'file'],
];

const mobileQuestions: Record<string, string> = {
  'UTH CHAT có dùng được trên iPhone không?': 'Mình dùng UTH CHAT trên iPhone được chứ?',
  'Mình có thể gửi tài liệu trong nhóm không?': 'Làm sao để gửi tài liệu vào nhóm?',
};

const questions = [
  ['Ai có thể sử dụng UTH CHAT?', 'Sinh viên và giảng viên UTH có thể dùng email trường để đăng nhập, tìm bạn, lập nhóm và trao đổi tài liệu.'],
  ['Mình tìm bạn cùng lớp bằng cách nào?', 'Trong Danh bạ, nhập email UTH của bạn cùng lớp rồi chọn tìm kiếm.'],
  ['UTH CHAT có dùng được trên iPhone không?', 'Bạn có thể mở phiên bản web trên trình duyệt của iPhone.'],
  ['Làm sao để tạo nhóm cho môn học?', 'Trong màn hình trò chuyện, chọn tạo nhóm, đặt tên nhóm và chọn các thành viên.'],
  ['Mình có thể gửi tài liệu trong nhóm không?', 'Có. Mở cuộc trò chuyện nhóm và chọn đính kèm tệp để chia sẻ tài liệu.'],
];

function Details({ items }: { items: string[][] }) {
  return <Accordion type="single" collapsible defaultValue="0" className="uth-details">
    {items.map(([title, description, icon], index) =>
      <AccordionItem key={title} value={String(index)} className="detail">
        <Header>
          <Trigger className={icon ? 'uth-feature-label' : 'uth-question'}>
            {icon && <span className="round"><Icon name={icon} /></span>}
            {icon ? <span className="feature-name">{title}</span> : mobileQuestions[title] ? <>
              <span className="wide">{title}</span>
              <span className={index === 2 ? 'narrow uth-question-ios' : 'narrow'}>{mobileQuestions[title]}</span>
            </> : title}
            <span className="sign"><Icon name="plus" /><Icon name="minus" /></span>
          </Trigger>
        </Header>
        <Content className="detail-panel"><p className="uth-desc">{description}</p></Content>
      </AccordionItem>)}
  </Accordion>;
}

export function Features() {
  return <section id="tinh-nang" className="frame features">
    <div><Label>TÍNH NĂNG</Label>
      <h2><span className="uth-line uth-features-a">TỪ BÀI VỞ</span>
        <span className="uth-line uth-features-b">ĐẾN KÈO VUI.</span></h2>
    </div>
    <img loading="lazy" className="devices" src="/landing/devices.webp" alt="UTH CHAT trên Web, Android và iOS" />
    <Details items={features} />
  </section>;
}

const clubs = [
  ['basketball', 'THỂ THAO', 'CLB BÓNG RỔ'],
  ['music', 'NGHỆ THUẬT', 'CLB ÂM NHẠC'],
  ['photography', 'SÁNG TẠO', 'CLB NHIẾP ẢNH'],
] as const;

export function Clubs() {
  return <section id="cong-dong" className="frame clubs">
    <Label>CỘNG ĐỒNG UTH</Label>
    <h2><span className="uth-line uth-community-title">TÌM HỘI HỢP GU.</span>
      <Icon name="asterisk" /><Icon name="spark" /></h2>
    <Destination className="under" target="groups">Khám phá các nhóm</Destination>
    <div className="cards">
      {clubs.map(([key, category, title], index) =>
        <Destination key={key} className="club" target={key}>
          <img loading="lazy" src={'/landing/club-' + key + '.webp'} alt="" />
          {index === 0 ? <img className="rays" src="/landing/rays.svg" alt="" /> : <Icon name={index === 1 ? 'music' : 'focus'} />}
          <span className="uth-label">{category}</span>
          <span className={'uth-line uth-club-title' + (index ? ' uth-club-small' : '')}>{title}</span>
        </Destination>)}
    </div>
  </section>;
}

export function Search() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateUthContactEmail(String(new FormData(event.currentTarget).get('friend') ?? ''));
    setError(result.error);
    if (!result.valid) return;
    setPending(true);
    navigate('/login', { state: { friendEmail: result.normalized } });
  }

  return <section id="tim-ban" className="find">
    <div className="frame">
      <div className="lookup">
        <Label tone="-dark">TÌM BẠN QUA EMAIL</Label>
        <h2><span className="uth-line uth-search-title">BẮT SÓNG BẠN MỚI.</span></h2>
        <p className="uth-find-copy">Có email trường của bạn ấy? Nhập vào đây <br className="narrow" />để tìm <br className="wide" />và gửi lời mời kết bạn.</p>
        <form onSubmit={search} noValidate aria-busy={pending}>
          <Icon name="mail" />
          <input name="friend" type="email" placeholder="Nhập email UTH của bạn bè" aria-label="Email UTH của bạn bè"
            aria-invalid={!!error} aria-describedby="lookup-status" onChange={() => setError(null)} />
          <button aria-label="Tìm bạn" disabled={pending}><Icon name="search" /></button>
        </form>
        <p id="lookup-status" role="status">{pending ? 'Đang mở đăng nhập…' : error}</p>
      </div>
      <div className="snapshot">
        <Icon name="spark" /><Icon name="spark" />
        <div className="photo">
          <img loading="lazy" src="/landing/students-chat.webp" alt="Sinh viên giới thiệu ba màn hình UTH CHAT" />
          <img className="tape" loading="lazy" src="/landing/tape.svg" alt="" />
        </div>
        <div className="uth-profile">
          <img loading="lazy" src="/landing/avatar-search.webp" alt="" />
          <div><strong>Hoàng Nam</strong><br />Sinh viên UTH</div><Icon name="plus" />
        </div>
        <img className="sketch" loading="lazy" src="/landing/search-arrow.svg" alt="" />
      </div>
    </div>
  </section>;
}

export function Faq() {
  return <section className="frame faq" id="faq">
    <div><Label>HỎI ĐÁP</Label>
      <h2><span className="uth-line uth-faq-a">BẠN CÒN</span>
        <span className="uth-line uth-faq-b">THẮC MẮC?</span>
        <img loading="lazy" src="/landing/question.svg" alt="" /></h2>
    </div>
    <Details items={questions} />
    <div className="help"><p className="wide uth-desc">Cần hỗ trợ thêm?</p>
      <Destination target="support" className="under">Liên hệ UTH CHAT</Destination>
    </div>
  </section>;
}
