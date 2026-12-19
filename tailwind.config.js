/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'cw-bg': '#0C0E12',
        'cw-deep': '#111419',
        'cw-surface': '#161A21',
        'cw-surface-2': '#1B2028',
        'cw-primary': '#C8965A',
        'cw-blue': '#8FA6B8',
        'cw-secondary': '#C8965A',
        'cw-accent': '#C8965A',
        'cw-accent-soft': '#E0B77E',
        'cw-accent-strong': '#A97842',
        'cw-pink': '#B9854A',
        'cw-text': '#E8E9EC',
        'cw-muted': '#9AA0A6',
        'cw-border': 'rgba(255, 255, 255, 0.08)'
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'Segoe UI Variable Text', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Rubik', 'Manrope', 'Segoe UI Variable Display', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Mono', 'Consolas', 'monospace']
      },
      boxShadow: {
        glow: '0 10px 28px rgba(200, 150, 90, 0.16)',
        'glow-sm': '0 6px 16px rgba(200, 150, 90, 0.12)',
        panel: '0 18px 44px rgba(0, 0, 0, 0.34)'
      }
    }
  },
  plugins: []
};
