/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff',
          100: '#dbe6fe',
          200: '#bed0fd',
          300: '#92b2fc',
          400: '#5f8af8',
          500: '#3b65f0',
          600: '#2747e3',
          700: '#2037c4',
          800: '#1f329e',
          900: '#1e2e7d',
        },
      },
    },
  },
  plugins: [],
};
