import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { Brand, Icon } from './shared';

const links = [
  ['trang-chu', 'Trang chủ'], ['tinh-nang', 'Tính năng'],
  ['cong-dong', 'Cộng đồng'], ['faq', 'Hỏi đáp'],
];

const milestones = ['trang-chu', 'tinh-nang', 'cong-dong', 'tim-ban', 'faq', 'campus'];

export function Header() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('trang-chu');
  const toggle = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const header = bar.current!;
    const sections = milestones.map(id => document.getElementById(id)!);
    let frame = 0;
    let previous = -1;
    function update() {
      frame = 0;
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      const edge = header.offsetHeight + 1;
      let step = 0;
      if (window.scrollY > 0) {
        step = window.scrollY >= bottom - 1 ? milestones.length
          : sections.filter(section => section.getBoundingClientRect().top <= edge).length - 1;
      }
      header.classList.toggle('scrolled', window.scrollY > 50);
      if (previous === step) return;
      previous = step;
      header.style.setProperty('--progress', String(step / milestones.length));
      // Tìm bạn dùng chung mục Cộng đồng trên thanh điều hướng.
      const current = links.filter(([id]) => milestones.indexOf(id) <= step).at(-1);
      setActive(current?.[0] ?? 'trang-chu');
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    sections.forEach(section => observer.observe(section));
    observer.observe(header.closest('.uth-landing')!);
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
    };
  }, []);

  useLayoutEffect(() => {
    const nav = menu.current!;
    const link = nav.querySelector<HTMLElement>('[aria-current]')!;
    function align() {
      if (!link.offsetWidth) return;
      nav.style.setProperty('--line-x', link.offsetLeft + 'px');
      nav.style.setProperty('--line-width', link.offsetWidth + 'px');
    }
    const observer = new ResizeObserver(align);
    observer.observe(nav);
    observer.observe(link);
    align();
    return () => observer.disconnect();
  }, [active, open]);

  return <div ref={bar} className="landing-bar">
    <div aria-hidden="true" className="scroll-track"><span /></div>
    <header className="frame uth-nav" onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        toggle.current?.focus();
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <Brand />
      <Link className="login-link" to="/login">Đăng nhập</Link>
      <button ref={toggle} className="menu-toggle" aria-label={open ? 'Đóng menu' : 'Mở menu'}
        aria-expanded={open} aria-controls="home-nav" onClick={() => setOpen(!open)}>
        {open ? <X /> : <Icon name="menu" />}
      </button>
      <nav ref={menu} id="home-nav" data-open={open} aria-label="Điều hướng chính">
        {links.map(([id, label]) => <a key={id} href={'#' + id}
          aria-current={active === id ? 'location' : undefined} onClick={() => setOpen(false)}>{label}</a>)}
      </nav>
    </header>
  </div>;
}
