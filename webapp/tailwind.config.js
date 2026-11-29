/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Outfit', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      colors: { card: '#6D28D9' },
      keyframes: {
        rise: { '0%': { transform: 'translateY(110%)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
        pop: { '0%': { transform: 'scale(.6)', opacity: '0' }, '100%': { transform: 'scale(1)', opacity: '1' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        sheet: { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } },
        fade: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
      },
      animation: {
        rise: 'rise .45s cubic-bezier(.2,.8,.2,1) both',
        pop: 'pop .4s cubic-bezier(.2,.9,.3,1.3) both',
        shimmer: 'shimmer 1.4s linear infinite',
        sheet: 'sheet .3s cubic-bezier(.2,.8,.2,1) both',
        fade: 'fade .2s ease both',
      },
    },
  },
  plugins: [],
};
