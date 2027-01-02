/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  corePlugins: {
    // Preserve the original landing styles and browser defaults.
    preflight: false,
  },
  theme: { extend: {} },
  plugins: [],
};
