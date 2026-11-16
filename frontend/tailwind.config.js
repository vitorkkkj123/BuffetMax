/** @type {import('tailwindcss').Config} */
export default {
  content: ['./*.html', './src/js/**/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif']
      },
      colors: {
        canvas: '#FAF9F6',
        surface: '#FFFFFF',
        ink: '#1C1917'
      }
    }
  },
  plugins: []
};
