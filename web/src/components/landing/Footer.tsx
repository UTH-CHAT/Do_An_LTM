import { Link } from 'react-router-dom';
import { Actions, Brand, Destination, Icon } from './shared';

export function Footer() {
  return <footer>
    <div className="closing" id="tai-ung-dung">
      <div className="frame">
        <h2><span className="uth-line uth-end-title">VÀO CHAT THÔI!</span>
          <img loading="lazy" src="/landing/smile-cream.svg" alt="" /></h2>
        <Actions />
        <div className="mailbox">
          <Icon name="spark" /><Icon name="spark" />
          <div className="note">
            <p className="uth-label">HỘP THƯ UTH CHAT</p>
            <h3 className="uth-line uth-note-title">NHẮN TỤI MÌNH!</h3>
            <Destination target="feedback" className="under">Gửi góp ý hoặc báo lỗi</Destination>
            <img loading="lazy" src="/landing/envelope.webp" alt="" />
          </div>
        </div>
      </div>
    </div>
    <div className="frame">
      <div className="columns uth-footer-copy">
        <div>
          <Brand />
          <p>Trường Đại học Giao thông vận tải<br />Thành phố Hồ Chí Minh</p>
          <img className="footer-plane" src="/landing/footer-plane.svg" loading="lazy" alt="" />
        </div>
        <div><h2 className="uth-footer-label">Khám phá</h2>
          <a href="#trang-chu">Trang chủ</a><a href="#tinh-nang">Tính năng</a>
          <a href="#cong-dong">Cộng đồng</a><a href="#tim-ban">Tìm bạn</a>
        </div>
        <div><h2 className="uth-footer-label">Trợ giúp</h2>
          <a href="#faq">Hỏi đáp</a><Link to="/login">Cách đăng nhập</Link>
          <Destination target="report">Báo lỗi ứng dụng</Destination>
          <Destination target="feedback">Gửi góp ý</Destination>
        </div>
        <div className="contacts">
          <h2 className="uth-footer-label">Liên hệ nhà trường</h2>
          <p><Icon name="pin" />2 Võ Oanh, P. Thạnh Mỹ Tây,<br />TP. Hồ Chí Minh</p>
          <a href="tel:+842835128986"><Icon name="phone" />(028) 3512 8986</a>
          <div>
            <a href="https://ut.edu.vn/"><Icon name="globe" />ut.edu.vn</a>
            <a href="https://www.facebook.com/TruongDHGiaothongvantaiTPHCM"><Icon name="facebook" />Facebook UTH</a>
          </div>
        </div>
      </div>
      <div className="uth-legal">
        <span className="uth-copyright">© 2026 UTH CHAT</span>
        <div><Destination target="privacy">Chính sách bảo mật</Destination>·<Destination target="terms">Điều khoản sử dụng</Destination></div>
        <a href="#trang-chu" className="round" aria-label="Về đầu trang"><Icon name="up" /></a>
      </div>
    </div>
  </footer>;
}
