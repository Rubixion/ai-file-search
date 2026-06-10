/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Indie dark theme palette
        'canvas': '#0D0E12',     // Almost black, slightly cool
        'panel': '#16181D',      // Slightly lighter for sidebars
        'surface': '#23262D',    // Card/Item background
        'surface-hover': '#2E323A',
        'accent': '#FF5D5D',     // Punchy coral/red for primary actions
        'accent-dim': '#C83E3E',
        'text-main': '#EDEDED',
        'text-muted': '#8F939C',
        'border-subtle': '#2E323A',
      },
      fontFamily: {
        'sans': ['Inter', 'system-ui', 'sans-serif'],
        'mono': ['JetBrains Mono', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'glow': '0 0 20px rgba(255, 93, 93, 0.15)',
        'panel': '0 2px 20px rgba(0, 0, 0, 0.4)',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        }
      }
    },
  },
  plugins: [],
}
