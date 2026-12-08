/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sleep: { DEFAULT: '#6C63FF', soft: '#ECEAFF' },
        nursing: { DEFAULT: '#2FCB6B', soft: '#DFF7E8' },
        diaper: { DEFAULT: '#F2B33D', soft: '#FDF1DA' },
        accent: { DEFAULT: '#FF8A70', soft: '#FFE4DC' },
        ink: '#3A3A3A',
        muted: '#A3A3A3',
        sand: '#F1ECE6',
        field: '#F6F4F1',
      },
      fontFamily: { sans: ['Nunito', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 6px 24px rgba(0,0,0,0.06)' },
    },
  },
  plugins: [],
}
