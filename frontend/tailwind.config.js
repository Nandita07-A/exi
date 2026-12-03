/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#080D18',
          900: '#0B1220',
          850: '#101827',
          800: '#151F30',
          700: '#1C2940',
          600: '#25344C',
        },
        accent: {
          DEFAULT: '#00D4FF',
          soft: '#33DDFF',
          dim: '#0891B2',
        },
        gold: { DEFAULT: '#F5A623', soft: '#FFC15E', dim: '#B97A12' },
        success: '#22C55E',
        danger: '#EF4444',
        txt: { primary: '#F8FAFC', secondary: '#94A3B8', muted: '#64748B' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(148,163,184,0.06) inset, 0 18px 40px -24px rgba(0,0,0,0.8)',
        glow: '0 0 0 1px rgba(0,212,255,0.25), 0 0 24px -6px rgba(0,212,255,0.35)',
        'glow-amber': '0 0 0 1px rgba(245,166,35,0.25), 0 0 24px -8px rgba(245,166,35,0.35)',
      },
      backgroundImage: {
        'grid-faint': 'linear-gradient(rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.06) 1px, transparent 1px)',
        'radial-glow': 'radial-gradient(ellipse at top, rgba(0,212,255,0.12), transparent 55%)',
      },
      backgroundSize: { grid: '44px 44px' },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
        'slide-in-right': { from: { opacity: '0', transform: 'translateX(24px)' }, to: { opacity: '1', transform: 'translateX(0)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'pulse-ring': { '0%': { transform: 'scale(0.7)', opacity: '0.7' }, '100%': { transform: 'scale(1.8)', opacity: '0' } },
        'scan': { '0%': { transform: 'translateY(-100%)' }, '100%': { transform: 'translateY(700%)' } },
      },
      animation: {
        'fade-in': 'fade-in .4s ease both',
        'slide-up': 'slide-up .45s cubic-bezier(.16,.84,.44,1) both',
        'slide-in-right': 'slide-in-right .35s cubic-bezier(.16,.84,.44,1) both',
        shimmer: 'shimmer 1.6s infinite',
        'pulse-ring': 'pulse-ring 2.4s ease-out infinite',
        scan: 'scan 4.5s linear infinite',
      },
      transitionTimingFunction: { premium: 'cubic-bezier(.16,.84,.44,1)' },
    },
  },
  plugins: [],
}
