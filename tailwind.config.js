/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Segoe UI"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif']
      },
      boxShadow: {
        soft: '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)',
        panel: '-8px 0 32px rgba(15, 23, 42, 0.08)',
        modal: '0 20px 50px rgba(15, 23, 42, 0.14)'
      }
    }
  },
  plugins: []
}
