// Lets classes like bg-brand/30 work with CSS-variable colours.
const color =
  (name) =>
  ({ opacityValue }) =>
    opacityValue === undefined || String(opacityValue).startsWith('var(')
      ? `var(${name})`
      : `color-mix(in srgb, var(${name}) ${Number(opacityValue) * 100}%, transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Small phones: the calculator must fit without scrolling
      screens: { short: { raw: '(max-height: 740px)' } },
      colors: {
        app: color('--bg-app'),
        surface: color('--bg-surface'),
        'surface-2': color('--bg-surface-2'),
        elevated: color('--bg-elevated'),
        fg: color('--text-primary'),
        muted: color('--text-muted'),
        subtle: color('--text-subtle'),
        border: color('--border-default'),
        'border-strong': color('--border-strong'),
        brand: {
          DEFAULT: color('--brand'),
          fg: color('--brand-fg'),
          muted: color('--brand-muted'),
        },
        hero: color('--hero'),
        today: color('--today'),
        success: {
          DEFAULT: color('--success'),
          muted: color('--success-muted'),
        },
        danger: {
          DEFAULT: color('--danger'),
          muted: color('--danger-muted'),
        },
        accent: {
          violet: color('--accent-violet'),
          emerald: color('--accent-emerald'),
          amber: color('--accent-amber'),
        },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        float: 'var(--shadow-float)',
        brand: 'var(--shadow-brand)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.25rem',
        '4xl': '1.5rem',
      },
      fontFamily: {
        sans: ['"Anek Latin"', 'system-ui', 'sans-serif'],
        display: ['"Anek Latin"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        display: ['2.5rem', { lineHeight: '1.05', letterSpacing: '-0.03em', fontWeight: '700' }],
        h1: ['1.625rem', { lineHeight: '1.2', letterSpacing: '-0.01em', fontWeight: '600' }],
        h2: ['1.125rem', { lineHeight: '1.35', letterSpacing: '-0.01em', fontWeight: '600' }],
        caption: ['0.6875rem', { lineHeight: '1', letterSpacing: '0.08em', fontWeight: '600' }],
      },
      animation: {
        'fade-in': 'fadeIn 0.35s ease-out',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
