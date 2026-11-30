/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        // System fonts only: fast, works offline, Android ships Noto Sans Devanagari
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', '"Noto Sans Devanagari"', 'sans-serif'],
      },
      keyframes: {
        ripple: {
          '0%': { transform: 'scale(1)', opacity: '0.45' },
          '100%': { transform: 'scale(2.2)', opacity: '0' },
        },
        rise: {
          '0%': { transform: 'translateY(12px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      animation: {
        ripple: 'ripple 1.6s ease-out infinite',
        rise: 'rise .28s ease-out both',
      },
    },
  },
  plugins: [],
};
