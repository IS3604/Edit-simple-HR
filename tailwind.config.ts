import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#EE6A3F', 50: '#FEF3EE', 100: '#FDE3D7', 200: '#F9C3AA', 600: '#C94E1E', 700: '#B4441C' },
        ink: { DEFAULT: '#211B17', 700: '#3B3532', 600: '#55504C', 500: '#6E6965', 400: '#8A847F', 300: '#D6D2CE' },
        canvas: '#F7F6F5',
        line: '#E9E6E3',
        sidebar: '#FFFFFF',
        night: { DEFAULT: '#171514', 800: '#211E1C', 700: '#2C2826', 600: '#3A3532' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        display: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        xs: '0 1px 2px rgba(24,24,27,0.04)',
        card: '0 1px 2px rgba(33,27,23,0.04), inset 0 1px 0 rgba(255,255,255,0.7)',
        soft: '0 1px 2px rgba(24,24,27,0.04)',
        pop: '0 16px 40px -12px rgba(24,24,27,0.28), 0 2px 6px rgba(24,24,27,0.06)',
      },
      fontSize: { '2xs': ['11px', '16px'] },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'translateY(6px) scale(.985)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-in': 'fade-in .15s ease-out', 'pop-in': 'pop-in .18s cubic-bezier(.2,.8,.2,1)' },
    },
  },
  plugins: [],
} satisfies Config;
