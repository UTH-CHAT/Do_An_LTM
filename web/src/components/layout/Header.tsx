import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, LogIn, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { UnderlineLink } from '@/components/common/UnderlineLink';
import { Logo } from '@/components/layout/Logo';
import { siteContent } from '@/data/site';
import { cn } from '@/lib/utils';

export function Header() {
  const [scrolled, setScrolled] = useState<boolean>(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b border-white/10 bg-uth-deep/95 text-white backdrop-blur-md transition-shadow duration-300 motion-reduce:transition-none',
        scrolled && 'shadow-lg shadow-black/15',
      )}
    >
      <div
        className={cn(
          'container flex items-center justify-between gap-4 transition-[height] duration-300 motion-reduce:transition-none',
          scrolled ? 'h-16' : 'h-[72px]',
        )}
      >
        <Logo />

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-7 lg:flex">
          {siteContent.navItems.map((item) => (
            <UnderlineLink
              key={item.href}
              href={item.href}
              className="text-[15px] font-medium text-white/95 hover:text-white"
            >
              {item.label}
            </UnderlineLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Button
            asChild
            variant="outline"
            className="border-white/30 text-[15px] text-white hover:bg-white/10 hover:text-white"
          >
            <Link to="/login">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Đăng nhập Web
            </Link>
          </Button>

          <Button
            asChild
            className="bg-uth-mint text-[15px] text-uth-deeper hover:bg-uth-mint-soft"
          >
            <Link to={siteContent.headerCta.href}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {siteContent.headerCta.label}
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="border-white/30 text-white hover:bg-white/10 hover:text-white"
          >
            <Link to="/login">Đăng nhập Web</Link>
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Mở menu điều hướng"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="border-white/10 bg-uth-deeper text-white"
            >
              <SheetHeader className="pb-6">
                <SheetTitle className="text-left text-white">
                  {siteContent.brandName}
                </SheetTitle>
              </SheetHeader>

              <nav aria-label="Menu di động" className="flex flex-col gap-4">
                {siteContent.navItems.map((item, index) => (
                  <SheetClose asChild key={item.href}>
                    <Link
                      to={item.href}
                      style={{ animationDelay: `${index * 60}ms` }}
                      className="link-underline animate-slide-in-right motion-reduce:animate-none w-fit py-1 text-lg font-medium text-white/95 hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </SheetClose>
                ))}
              </nav>

              <div
                style={{ animationDelay: `${siteContent.navItems.length * 60}ms` }}
                className="mt-8 flex flex-col gap-3 animate-fade-up motion-reduce:animate-none"
              >
                <SheetClose asChild>
                  <Button
                    asChild
                    className="w-full bg-uth-mint text-base text-uth-deeper hover:bg-uth-mint-soft"
                  >
                    <Link to={siteContent.headerCta.href}>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {siteContent.headerCta.label}
                    </Link>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full border-white/25 text-base text-white hover:bg-white/10 hover:text-white"
                  >
                    <Link to="/login">
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      Đăng nhập Web
                    </Link>
                  </Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
