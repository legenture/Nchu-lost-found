/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--c-primary-rgb) / <alpha-value>)',
          soft: 'var(--c-primary-soft)'
        },
        ink: 'var(--c-ink)',
        muted: 'var(--c-muted)',
        placeholder: 'var(--c-placeholder)',
        page: 'var(--c-page)',
        line: 'var(--c-line)',
        surface: 'var(--c-surface)'
      },
      borderRadius: {
        card: '14px',
        field: '10px'
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        nav: 'var(--shadow-nav)'
      },
      fontSize: {
        title: ['20px', { lineHeight: '1.5', fontWeight: '600' }],
        'card-title': ['15px', { lineHeight: '1.5', fontWeight: '500' }],
        body: ['14px', { lineHeight: '1.5' }],
        aux: ['12px', { lineHeight: '1.5' }]
      }
    }
  },
  plugins: []
};
