const rgb = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const hsl = (name) => `hsl(var(--${name}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { cairo: ['var(--font)'] }, // the shared pages call the app's own face by this name
      colors: {
        ink: rgb('ink'), danger: rgb('danger'), sheet: rgb('sheet'), dock: rgb('dock'), apricot: rgb('apricot'), petrol: rgb('petrol'),
        avatar: { DEFAULT: rgb('avatar'), ink: rgb('avatar-ink') },
        background: hsl('background'), foreground: hsl('foreground'), border: hsl('border'),
        primary: { DEFAULT: hsl('primary'), foreground: hsl('primary-foreground') },
        muted: { foreground: hsl('muted-foreground') },
      },
    },
  },
};
