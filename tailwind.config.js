/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#f4f5f7', line: '#dfe2e7', ink: { DEFAULT: '#1b2330', soft: '#4a5463', mute: '#5f6875' },
        // Abattoir colours: deep green for the chrome and primary actions, yellow as the accent.
        brand: { 50: '#edf6f0', 100: '#d3e8da', 600: '#1f6b3f', 700: '#185833', 800: '#124428', 900: '#0d331e' },
        gold: { 100: '#fdf3cf', 300: '#f6d763', 400: '#f2c832', 500: '#e0b315', 700: '#8a6a00' },
        ok: { 50: '#e9f6ee', 600: '#2e8051', 700: '#226640' },
        warn: { 50: '#fdf1e6', 600: '#b5590e', 700: '#8f450b' },
        bad: { 50: '#fbeeee', 600: '#a83a3a', 700: '#8a2e2e' },
      },
      fontFamily: { sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'], mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'] },
      borderRadius: { DEFAULT: '6px', md: '8px', lg: '12px' },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.05)',
        lift: '0 6px 16px -4px rgba(16,24,40,.12), 0 2px 4px rgba(16,24,40,.06)',
        pop: '0 16px 40px -8px rgba(13,51,30,.28)',
      },
      keyframes: {
        'rise-in': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'scale-in': { from: { opacity: '0', transform: 'scale(.96)' }, to: { opacity: '1', transform: 'none' } },
        'drawer-in': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: '0', transform: 'translateY(12px) scale(.98)' }, to: { opacity: '1', transform: 'none' } },
        'ping-soft': { '0%': { transform: 'scale(1)', opacity: '.55' }, '80%,100%': { transform: 'scale(2.4)', opacity: '0' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
      },
      animation: {
        'page-in': 'rise-in .34s cubic-bezier(.2,.7,.2,1) both',
        'fade-in': 'fade-in .2s ease-out both',
        'scale-in': 'scale-in .18s cubic-bezier(.2,.7,.2,1) both',
        'drawer-in': 'drawer-in .26s cubic-bezier(.2,.7,.2,1) both',
        'sheet-in': 'sheet-in .28s cubic-bezier(.2,.7,.2,1) both',
        'toast-in': 'toast-in .28s cubic-bezier(.2,.7,.2,1) both',
        'ping-soft': 'ping-soft 1.8s cubic-bezier(0,0,.2,1) infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
