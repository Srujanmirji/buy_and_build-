import {
  colors,
  defaultLine,
  ground,
  lines,
  ringOffset,
  variables,
  words,
} from './theme-colors.js';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', 'html.dark'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors,
      // One variable per colour and role, so each can differ between themes.
      backgroundColor: ground,
      gradientColorStops: ground,
      textColor: words,
      placeholderColor: words,
      fill: words,
      stroke: words,
      caretColor: words,
      textDecorationColor: words,
      accentColor: words,
      borderColor: { ...lines, DEFAULT: defaultLine },
      divideColor: lines,
      ringColor: lines,
      outlineColor: lines,
      ringOffsetColor: { ...lines, DEFAULT: ringOffset },
      fontFamily: {
        heading: ['Manrope', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // Wrong code: a short lateral shake reads as "no" before the user has
        // finished reading the error text.
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-5px)' },
          '40%, 80%': { transform: 'translateX(5px)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '60%': { opacity: '1', transform: 'scale(1.08)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        // Indeterminate sweep for the verifying bar — the wait is a round trip
        // to MSG91, so there is no real percentage to show.
        sweep: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(300%)' },
        },
        'ring-pulse': {
          '0%': { transform: 'scale(1)', opacity: '0.5' },
          '100%': { transform: 'scale(1.7)', opacity: '0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) both',
        shake: 'shake 0.4s ease-in-out',
        'pop-in': 'pop-in 0.45s cubic-bezier(0.16, 1, 0.3, 1) both',
        sweep: 'sweep 1.1s ease-in-out infinite',
        'ring-pulse': 'ring-pulse 1.6s ease-out infinite',
      },
      boxShadow: {
        card: '0 10px 30px rgba(9, 38, 52, 0.07)',
        'card-hover': '0 18px 44px rgba(9, 38, 52, 0.14)',
      },
      maxWidth: {
        'container-max': '1280px',
      },
    },
  },
  plugins: [({ addBase }) => addBase(variables)],
};
