/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta oficial Moldlaser 3D
        primary: {
          DEFAULT: '#E60067',
          hover: '#C40058',
          50: '#FFF0F6',
          100: '#FFD6E8',
          200: '#FFADD1',
          500: '#E60067',
          600: '#C40058',
          700: '#9E0047',
        },
        secondary: {
          DEFAULT: '#00B4D8',
          hover: '#0096C7',
          50: '#E6F8FC',
          100: '#C2EEF7',
          200: '#8FE0F0',
          500: '#00B4D8',
          600: '#0096C7',
          700: '#0077A0',
        },
        accent: {
          DEFAULT: '#F77F00',
          hover: '#D66D00',
          50: '#FFF4E6',
          100: '#FFE3C2',
          200: '#FFC985',
          500: '#F77F00',
          600: '#D66D00',
          700: '#A85500',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          muted: '#F8FAFC',
          border: '#E2E8F0',
        },
        ink: {
          DEFAULT: '#0F172A',
          muted: '#64748B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)',
        lift: '0 10px 30px -12px rgb(15 23 42 / 0.18)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #E60067 0%, #F77F00 55%, #00B4D8 100%)',
      },
    },
  },
  plugins: [],
};
