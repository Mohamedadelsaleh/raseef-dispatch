import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F2EFE8',
        paper2: '#E9E4D9',
        ink: '#16150F',
        muted: '#6E6A5E',
        line: '#CFC9B8',
        accent: '#C7401B',
        ok: '#2F6A4C',
        warn: '#96650A',
        bad: '#A2261B',
        blue: '#1F4FD8',
        plum: '#7B2D62',
      },
      fontFamily: {
        sans: ['var(--font-archivo)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-plex-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      letterSpacing: { label: '0.14em', tightish: '-0.02em' },
      borderRadius: { none: '0', sm: '1px' },
    },
  },
  plugins: [],
}
export default config
