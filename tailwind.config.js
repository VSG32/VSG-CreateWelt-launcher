/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'cw-bg': '#06060f',
        'cw-deep': '#09091a',
        'cw-surface': '#0f0f24',
        'cw-surface-2': '#151532',
        'cw-primary': '#38bdf8',
        'cw-blue': '#3b82f6',
        'cw-secondary': '#8b5cf6',
        'cw-accent': '#c084fc',
        'cw-pink': '#e879f9',
        'cw-text': '#ecebff',
        'cw-muted': '#9aa0c5',
        'cw-border': 'rgba(139, 92, 246, 0.18)'
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        display: ['Unbounded', 'Russo One', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace']
      },
      boxShadow: {
        glow: '0 0 36px rgba(139, 92, 246, 0.35)',
        'glow-sm': '0 0 18px rgba(56, 189, 248, 0.25)',
        panel: '0 24px 80px rgba(0, 0, 0, 0.55)'
      }
    }
  },
  plugins: []
};
