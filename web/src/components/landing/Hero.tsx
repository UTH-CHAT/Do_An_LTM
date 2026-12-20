import { Actions, Icon, Label } from './shared';

const topics = ['NHẮN TIN', 'CHAT NHÓM', 'GỌI VIDEO', 'GỬI TÀI LIỆU', 'TÌM BẠN'];

export function Hero() {
  return <section className="hero" id="trang-chu">
    <div className="frame">
      <div className="intro">
        <Label tone="-lime">DÀNH CHO SINH VIÊN UTH</Label>
        <h1><span className="uth-line uth-hero-a">CHUNG TRƯỜNG.</span>
          <span className="uth-line uth-hero-b">CHUNG SÓNG.</span></h1>
        <p className="uth-lead">Nhắn tin với lớp, gọi video cho nhóm đồ án hay rủ <br />hội bạn ra sân sau giờ học. Tất cả trên UTH CHAT.</p>
        <Actions />
      </div>
      <div className="students">
        <img className="people" fetchPriority="high" src="/landing/hero-students.webp" alt="Năm sinh viên UTH" />
        <img className="plane" src="/landing/plane.svg" alt="" />
        <img className="smile" src="/landing/smile.svg" alt="" />
        <img className="rays" src="/landing/rays.svg" alt="" />
        <div className="ask"><img src="/landing/avatar-chat.webp" alt="" />Ai ra sân không?<Icon name="spark" /><Icon name="spark" /></div>
        <div className="reply">Có tụi mình! <Icon name="check" /></div>
      </div>
    </div>
    <div className="strip">
      {[0, 1].map(copy => (
        <div className="ticker" key={copy} aria-hidden={copy === 1}>
          {topics.map(topic => <div key={topic}>
            <Icon name="asterisk" /><span className="uth-line uth-ribbon">{topic}</span>
          </div>)}
        </div>
      ))}
    </div>
  </section>;
}
