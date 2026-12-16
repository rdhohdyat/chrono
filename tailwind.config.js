/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Georgia"', '"Iowan Old Style"', '"Palatino Linotype"', 'serif'],
        sans: ['"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Cascadia Mono"', '"Consolas"', 'ui-monospace', 'monospace']
      },
      colors: {
        paper: '#F5F2EB',
        ivory: '#FFFDF9',
        linen: '#EFECE4',
        ink: {
          DEFAULT: '#1C1917',
          secondary: '#57534E',
          muted: '#6B655E'
        },
        rule: '#DDD7CC',
        control: '#8C8478',
        vermilion: {
          DEFAULT: '#B53820',
          hover: '#992D18',
          text: '#A63019',
          soft: '#FDF2EF',
          border: '#E8B8AD'
        }
      },
      boxShadow: {
        floating: '0 16px 40px rgba(28, 25, 23, 0.14), 0 2px 6px rgba(28, 25, 23, 0.06)',
        drawer: '-12px 0 36px rgba(28, 25, 23, 0.12)'
      }
    }
  },
  plugins: []
}
