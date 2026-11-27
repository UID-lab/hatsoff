/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Brand palette, built around the original site's navy (#17506f) and lime (#b3cb15)
        navy: {
          50: '#eef5f9',
          100: '#d6e7f0',
          200: '#adcfe0',
          300: '#7cb0c9',
          400: '#4a8aab',
          500: '#2c6d8f',
          600: '#17506f', // original brand navy
          700: '#123f59',
          800: '#0e3046',
          900: '#0a2233',
          950: '#061521',
        },
        lime: {
          50: '#f8fbe6',
          100: '#eef5c4',
          200: '#dfec8e',
          300: '#cde052',
          400: '#bdd52a',
          500: '#b3cb15', // original brand lime
          600: '#8ea10e',
          700: '#6b790f',
        },
        orchid: '#b675a7',
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Arial', 'sans-serif'],
        display: ['Barlow', 'Inter', 'system-ui', 'sans-serif'],
      },
      maxWidth: { site: '1200px' },
      boxShadow: {
        card: '0 1px 2px rgba(6,21,33,0.04), 0 8px 24px -12px rgba(6,21,33,0.18)',
        lift: '0 2px 4px rgba(6,21,33,0.06), 0 20px 40px -16px rgba(6,21,33,0.30)',
      },
    },
  },
  plugins: [],
};
