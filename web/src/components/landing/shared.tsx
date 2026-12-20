import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { landingLinks } from '@/data/landingLinks';
import { Notify } from './notify';

export function Destination({ target, children, className }: {
  target: keyof typeof landingLinks;
  children: ReactNode;
  className?: string;
}) {
  const notify = useContext(Notify);
  const href = landingLinks[target];
  return href ? <a className={className} href={href}>{children}</a> : (
    <button type="button" className={className} onClick={() => notify('Liên kết này hiện chưa khả dụng.')}>
      {children}
    </button>
  );
}

export function Icon({ name }: { name: string }) {
  const path = ['spark', 'asterisk'].includes(name) ? name : 'icons/' + name;
  return <i aria-hidden="true" className={'mark-' + name} style={{ maskImage: 'url(/landing/' + path + '.svg)' }} />;
}

export function Label({ children, tone = '' }: { children: string; tone?: string }) {
  return <p className="uth-label"><img src={'/landing/wave' + tone + '.svg'} alt="" />{children}</p>;
}

export function Brand() {
  return <a href="#trang-chu" className="brand-link">
    <img src="/landing/uth-white.svg" alt="" /><span className="uth-line uth-brand">UTH CHAT</span>
  </a>;
}

export function Actions() {
  return <div className="actions">
    <Link className="uth-cta uth-cta-web" to="/chat">Mở UTH CHAT</Link>
    <Destination className="uth-cta" target="android"><img src="/landing/android.svg" alt="" />Tải cho Android</Destination>
    <Destination className="uth-cta" target="ios"><img src="/landing/apple.svg" alt="" />Tải cho iOS</Destination>
  </div>;
}
