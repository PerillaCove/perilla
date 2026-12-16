/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./core/**/*.{ts,tsx}", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "selector",
  theme: {
    extend: {
      screens: {
        touch: { raw: "(pointer: coarse)" },
      },
      fontFamily: {
        "writing-ui": ["var(--ui-font)"],
        sans: ["var(--ui-font)"],
        "writing-prose": ["var(--prose-font)"],
        serif: ["var(--prose-font)"],
      },
      colors: {
        nl: {
          bg: "var(--nl-bg)",
          panel: "var(--nl-panel)",
          ink: "var(--nl-ink)",
          "ink-2": "var(--nl-ink-2)",
          "ink-3": "var(--nl-ink-3)",
          line: "var(--nl-line)",
          "line-soft": "var(--nl-line-soft)",
          accent: "var(--nl-accent)",
          "accent-deep": "var(--nl-accent-deep)",
          "accent-ink": "var(--nl-accent-ink)",
          "accent-soft": "var(--nl-accent-soft)",
          hover: "var(--nl-hover)",
          "on-accent": "var(--nl-on-accent)",
          connection: "var(--nl-connection)",
          "connection-deep": "var(--nl-connection-deep)",
          "connection-ink": "var(--nl-connection-ink)",
          "connection-soft": "var(--nl-connection-soft)",
          "on-connection": "var(--nl-on-connection)",
          saved: "var(--nl-saved)",
          danger: "var(--nl-danger)",
          "danger-soft": "var(--nl-danger-soft)",
        },
      },
      boxShadow: {
        nl: "var(--nl-shadow)",
        "nl-float": "var(--nl-shadow-float)",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "slide-from-right": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "slide-from-left": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        shake: {
          "0%, 35%": { transform: "translateX(0)" },
          "5%": { transform: "translateX(-2px)" },
          "10%": { transform: "translateX(2px)" },
          "15%": { transform: "translateX(-2px)" },
          "20%": { transform: "translateX(2px)" },
          "25%": { transform: "translateX(-2px)" },
          "30%": { transform: "translateX(2px)" },
          "32%": { transform: "translateX(0)" },
        },

        "note-enter": {
          "0%": { opacity: "0", transform: "translateY(5px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        fadeIn: "fadeIn 0.3s ease-in",
        "fade-in": "fade-in 0.5s ease-out",
        "slide-from-right": "slide-from-right 0.3s ease-out",
        "slide-from-left": "slide-from-left 0.3s ease-out",
        shake: "shake 2s ease-in-out infinite",
        "note-enter": "note-enter 0.18s ease-out",
      },
    },
  },
  plugins: [],
};
