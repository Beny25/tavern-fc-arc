/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0a0705',
        coal: '#120d09',
        oak: '#1d140d',
        walnut: '#2b1d12',
        bark: '#3d2916',
        leather: '#5a3b22',
        gold: { DEFAULT: '#c9a24a', hi: '#f0d078', dim: '#8a6d2e' },
        parchment: '#eadcb8',
        cream: '#f6ecd2',
        ember: '#d9622b',
        blood: '#a8392f',
        moss: '#6f9a55',
        rar: { common: '#b07a45', rare: '#6fa8d0', epic: '#a874d8', legendary: '#f0d078' },
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'],
        body: ['"Alegreya Sans"', 'Georgia', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      boxShadow: {
        gold: '0 0 0 1px rgba(201,162,74,0.5), 0 10px 30px -8px rgba(0,0,0,0.8), 0 0 24px -6px rgba(240,208,120,0.35)',
        card: '0 14px 30px -10px rgba(0,0,0,0.85)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        flicker: { '0%,100%': { opacity: '0.9' }, '50%': { opacity: '1' }, '30%': { opacity: '0.8' } },
        wobble: { '0%,100%': { transform: 'rotate(-2deg)' }, '50%': { transform: 'rotate(2deg)' } },
        pulseGold: { '0%,100%': { boxShadow: '0 0 0 0 rgba(240,208,120,0.5)' }, '50%': { boxShadow: '0 0 0 10px rgba(240,208,120,0)' } },
      },
      animation: {
        shimmer: 'shimmer 3.2s linear infinite',
        flicker: 'flicker 3s ease-in-out infinite',
        wobble: 'wobble 0.5s ease-in-out infinite',
        pulseGold: 'pulseGold 2.2s ease-out infinite',
      },
    },
  },
  plugins: [],
}
