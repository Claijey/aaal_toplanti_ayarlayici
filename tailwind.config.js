/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        card: 'var(--card)',
        fill: 'var(--fill)',
        label: 'var(--label)',
        label2: 'var(--label2)',
        sep: 'var(--sep)',
        accent: 'var(--accent)',
        green: 'var(--green)',
        orange: 'var(--orange)',
        red: 'var(--red)',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
