import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: '#3D2B1F',
        accent: '#B86B35',
        dark: '#1C1917',
        background: '#F7F3EE',
        surface: '#FFFFFF',
        secondary: '#6F675F',
        border: '#E8DFD5',
        success: '#217A55',
        error: '#C93B3B',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Fraunces"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
