import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        harbor: {
          navy: '#0B1F33',
          deep: '#12304A',
          teal: '#1F8A7A',
          mist: '#D7E6E2',
          foam: '#F3F7F6',
          ink: '#102433',
          sand: '#E8EEE9',
        },
      },
      fontFamily: {
        display: [
          'Iowan Old Style',
          'Palatino Linotype',
          'Palatino',
          'Book Antiqua',
          'Georgia',
          'serif',
        ],
        sans: [
          'Avenir Next',
          'Segoe UI',
          'Helvetica Neue',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        harbor: '0 24px 60px rgba(11, 31, 51, 0.18)',
      },
      keyframes: {
        drift: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        swell: {
          '0%': { transform: 'scaleX(0.92)', opacity: '0.55' },
          '50%': { transform: 'scaleX(1)', opacity: '0.9' },
          '100%': { transform: 'scaleX(0.92)', opacity: '0.55' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        drift: 'drift 6s ease-in-out infinite',
        swell: 'swell 5s ease-in-out infinite',
        fadeUp: 'fadeUp 0.7s ease-out both',
      },
    },
  },
  plugins: [],
};

export default config;
