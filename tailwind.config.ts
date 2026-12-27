import type { Config } from 'tailwindcss';

/** Colour from the theme variables in globals.css (light by day, blue night theme in the evening). */
const v = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        white: { DEFAULT: v('white') },
        canvas: { DEFAULT: v('canvas') },
        sidebar: { DEFAULT: v('sidebar') },
        subtle: { DEFAULT: v('subtle') },
        muted: { DEFAULT: v('muted') },
        line: { DEFAULT: v('line'), 'soft': v('line-soft'), 'strong': v('line-strong') },
        ink: { DEFAULT: v('ink'), 700: v('ink-700'), 600: v('ink-600'), 500: v('ink-500'), 400: v('ink-400'), 300: v('ink-300') },
        brand: { DEFAULT: v('brand'), 50: v('brand-50'), 100: v('brand-100'), 200: v('brand-200'), 300: v('brand-300'), 400: v('brand-400'), 500: v('brand-500'), 600: v('brand-600'), 700: v('brand-700'), 800: v('brand-800') },
        zinc: { 50: v('zinc-50'), 100: v('zinc-100'), 200: v('zinc-200'), 300: v('zinc-300') },
        amber: { 50: v('amber-50'), 100: v('amber-100'), 200: v('amber-200'), 300: v('amber-300'), 600: v('amber-600'), 700: v('amber-700'), 800: v('amber-800'), 900: v('amber-900') },
        emerald: { 50: v('emerald-50'), 100: v('emerald-100'), 200: v('emerald-200'), 500: v('emerald-500'), 600: v('emerald-600'), 700: v('emerald-700'), 800: v('emerald-800'), 900: v('emerald-900') },
        red: { 50: v('red-50'), 100: v('red-100'), 200: v('red-200'), 400: v('red-400'), 500: v('red-500'), 600: v('red-600'), 700: v('red-700'), 800: v('red-800') },
        sky: { 50: v('sky-50'), 100: v('sky-100'), 200: v('sky-200'), 500: v('sky-500'), 600: v('sky-600'), 700: v('sky-700'), 800: v('sky-800'), 900: v('sky-900') },
        violet: { 50: v('violet-50'), 100: v('violet-100'), 200: v('violet-200'), 500: v('violet-500'), 700: v('violet-700'), 800: v('violet-800') },
        rose: { 50: v('rose-50'), 100: v('rose-100'), 200: v('rose-200'), 500: v('rose-500'), 700: v('rose-700'), 800: v('rose-800') },
        orange: { 100: v('orange-100'), 800: v('orange-800') },
        night: { DEFAULT: '#171514', 800: '#211E1C', 700: '#2C2826', 600: '#3A3532' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        display: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        xs: '0 1px 2px rgba(24,24,27,0.04)',
        card: 'var(--shadow-card)',
        soft: '0 1px 2px rgba(24,24,27,0.04)',
        pop: 'var(--shadow-pop)',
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
