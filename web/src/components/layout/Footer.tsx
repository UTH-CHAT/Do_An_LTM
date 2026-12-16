import { Globe } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import { Logo } from '@/components/layout/Logo';
import { UnderlineLink } from '@/components/common/UnderlineLink';
import { siteContent, type SocialIconName } from '@/data/site';

function YoutubeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3v6Z" />
    </svg>
  );
}

function FacebookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

const socialIcons: Record<SocialIconName, ComponentType<SVGProps<SVGSVGElement>>> = {
  Youtube: YoutubeIcon,
  Facebook: FacebookIcon,
  Globe,
};

export function Footer() {
  const { footer } = siteContent;

  return (
    <footer className="bg-uth-deeper text-white">
      <div className="container py-10 md:py-12">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <Logo />
            <p className="text-lg font-semibold text-uth-mint">{footer.slogan}</p>
            <p className="max-w-sm text-base leading-relaxed text-white/80">
              {footer.description}
            </p>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-uth-line">
              {footer.quickLinksTitle}
            </h2>
            <ul className="space-y-2 text-base">
              {footer.quickLinks.map((item) => (
                <li key={item.href}>
                  <UnderlineLink
                    href={item.href}
                    className="text-white/90 hover:text-white"
                  >
                    {item.label}
                  </UnderlineLink>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-uth-line">
              {footer.supportTitle}
            </h2>
            <ul className="space-y-2 text-base">
              {footer.supportLinks.map((item) => (
                <li key={item.href}>
                  <UnderlineLink
                    href={item.href}
                    className="text-white/90 hover:text-white"
                  >
                    {item.label}
                  </UnderlineLink>
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-3 pt-2">
              {footer.socials.map((social) => {
                const IconComponent = socialIcons[social.icon];
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 text-white/85 transition-[transform,background-color,border-color,color] duration-200 hover:-translate-y-0.5 hover:border-uth-line hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-uth-line motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <IconComponent className="h-4 w-4" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-8 border-t border-white/10 pt-5 text-sm text-white/70">
          <p>{footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
