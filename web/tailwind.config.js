/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#f8fafb',
          dim: '#d8dadb',
          bright: '#f8fafb',
          container: {
            lowest: '#ffffff',
            low: '#f2f4f5',
            DEFAULT: '#eceeef',
            high: '#e6e8e9',
            highest: '#e1e3e4',
          },
        },
        'on-surface': {
          DEFAULT: '#191c1d',
          variant: '#3e4946',
        },
        'inverse-surface': {
          DEFAULT: '#2e3132',
          on: '#eff1f2',
        },
        primary: {
          DEFAULT: '#005e50',
          container: '#087968',
          fixed: '#98f3de',
          'fixed-dim': '#7cd7c2',
        },
        'on-primary': {
          DEFAULT: '#ffffff',
          container: '#a3fee9',
        },
        secondary: {
          DEFAULT: '#7e5700',
          container: '#feba39',
          fixed: '#ffdeac',
          'fixed-dim': '#feba39',
        },
        'on-secondary': {
          DEFAULT: '#ffffff',
          container: '#6f4c00',
        },
        tertiary: {
          DEFAULT: '#475466',
          container: '#5f6c7f',
          fixed: '#d6e3fa',
        },
        'on-tertiary': {
          DEFAULT: '#ffffff',
          container: '#e4edff',
          fixed: '#0f1c2c',
        },
        error: {
          DEFAULT: '#ba1a1a',
          container: '#ffdad6',
        },
        'on-error': {
          DEFAULT: '#ffffff',
          container: '#93000a',
        },
        outline: {
          DEFAULT: '#6e7a76',
          variant: '#bdc9c5',
        },
      },
      fontFamily: {
        heading: ['Manrope', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        card: '0px 4px 20px rgba(16, 29, 45, 0.05)',
        'card-hover': '0px 8px 30px rgba(16, 29, 45, 0.1)',
      },
      maxWidth: {
        'container-max': '1280px',
      },
    },
  },
  plugins: [],
};
