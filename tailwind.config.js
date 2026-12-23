/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        sidebar: 'var(--sidebar)',
        card: 'var(--card)',
        hover: 'var(--hover)',
        fill: 'var(--fill)',
        label: 'var(--label)',
        label2: 'var(--label2)',
        label3: 'var(--label3)',
        sep: 'var(--sep)',
        accent: 'var(--accent)',
        green: 'var(--green)',
        orange: 'var(--orange)',
        red: 'var(--red)',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          'Inter',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
