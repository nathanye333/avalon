/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        good: {
          DEFAULT: '#3b82f6',
          dark: '#1d4ed8',
        },
        evil: {
          DEFAULT: '#dc2626',
          dark: '#991b1b',
        },
        parchment: '#f5e9c8',
      },
    },
  },
  plugins: [],
};
