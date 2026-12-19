/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'cw-bg': '#0B0E14',
        'cw-deep': '#11151D',
        'cw-surface': '#171C26',
        'cw-surface-2': '#1D2430',
        'cw-primary': '#22D3EE',
        'cw-blue': '#8FA6B8',
        'cw-secondary': '#38BDF8',
        'cw-accent': '#22D3EE',
        'cw-accent-soft': '#67E8F9',
        'cw-accent-strong': '#38BDF8',
        'cw-pink': '#6366F1',
        'cw-text': '#F1F5F9',
        'cw-muted': '#94A3B8',
        'cw-border': 'rgba(255, 255, 255, 0.08)'
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'Segoe UI Variable Text', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Rubik', 'Manrope', 'Segoe UI Variable Display', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Mono', 'Consolas', 'monospace']
      },
      boxShadow: {
        glow: '0 10px 28px rgba(34, 211, 238, 0.16)',
        'glow-sm': '0 6px 16px rgba(56, 189, 248, 0.12)',
        panel: '0 18px 44px rgba(0, 0, 0, 0.34)'
      }
    }
  },
  plugins: []
};
