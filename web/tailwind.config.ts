import type { Config } from 'tailwindcss';
import tailwindcssAnimate from 'tailwindcss-animate';
import plugin from 'tailwindcss/plugin';

const EASE_OUT = 'cubic-bezier(0.22, 0.61, 0.36, 1)';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: '1rem',
        sm: '1.5rem',
        lg: '2rem',
      },
      screens: {
        '2xl': '1240px',
      },
    },
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        uth: {
          deep: '#0b5a43',
          deeper: '#08493a',
          mint: '#d7efe3',
          'mint-soft': '#e8f6ee',
          bg: '#f3faf6',
          line: '#8fd8b5',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-in-left': {
          '0%': { opacity: '0', transform: 'translateX(-40px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(40px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.94)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'draw-line': {
          '0%': { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'stat-pop': {
          '0%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.08)' },
          '100%': { transform: 'scale(1)' },
        },
        'arrow-nudge': {
          '0%, 100%': { transform: 'translateX(0)' },
          '50%': { transform: 'translateX(5px)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.55' },
          '70%': { transform: 'scale(1.18)', opacity: '0' },
          '100%': { transform: 'scale(1.18)', opacity: '0' },
        },
        'img-reveal': {
          '0%': { opacity: '0', transform: 'scale(1.04)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.28s ease-out',
        'accordion-up': 'accordion-up 0.25s ease-out',
        'fade-up': `fade-up 0.65s ${EASE_OUT} both`,
        'fade-in': `fade-in 0.55s ${EASE_OUT} both`,
        'page-fade-in': `fade-in 0.3s ${EASE_OUT} both`,
        'slide-in-left': `slide-in-left 0.7s ${EASE_OUT} both`,
        'slide-in-right': `slide-in-right 0.7s ${EASE_OUT} both`,
        'scale-in': `scale-in 0.65s ${EASE_OUT} both`,
        float: 'float 6s ease-in-out infinite',
        'draw-line': `draw-line 0.65s ${EASE_OUT} both`,
        shimmer: 'shimmer 2.2s ease-in-out infinite',
        'stat-pop': `stat-pop 0.3s ${EASE_OUT} both`,
        'arrow-nudge': 'arrow-nudge 2.4s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 3s cubic-bezier(0.22, 0.61, 0.36, 1) infinite',
        'img-reveal': `img-reveal 0.5s ${EASE_OUT} both`,
      },
    },
  },
  plugins: [
    tailwindcssAnimate,
    plugin(({ addUtilities }) => {
      addUtilities({
        '.link-underline': {
          'background-image': 'linear-gradient(#8fd8b5, #8fd8b5)',
          'background-repeat': 'no-repeat',
          'background-position': '0 100%',
          'background-size': '0% 2px',
          'padding-bottom': '3px',
          transition: 'background-size 0.45s cubic-bezier(0.22, 0.61, 0.36, 1)',
        },
        '.link-underline:hover, .link-underline:focus-visible, .group:hover .link-underline': {
          'background-size': '100% 2px',
        },
        '@media (prefers-reduced-motion: reduce)': {
          '.link-underline': {
            transition: 'none',
          },
        },
      });
    }),
  ],
};

export default config;
