/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0b0a0f",
          900: "#100f15",
          850: "#131219",
          800: "#18171f",
          700: "#211f29",
          600: "#2b2934",
          500: "#3a3744",
        },
        fg: {
          DEFAULT: "#f2f1f5",
          soft: "#c9c7d1",
          muted: "#a19eab",
          subtle: "#8d8a97",
        },
        accent: {
          DEFAULT: "hsl(262 83% 62%)",
          hover: "hsl(262 83% 56%)",
          text: "hsl(262 90% 76%)",
          soft: "hsl(262 83% 62% / 0.14)",
          ring: "hsl(262 90% 70%)",
        },
        /* Borders of form controls: 3:1 or better on every ink background (WCAG 1.4.11). */
        line: "#6e6a7a",
        success: "#7fd6a4",
        warn: "#f2c46d",
        danger: "#f38b8b",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      maxWidth: {
        container: "1120px",
      },
      borderRadius: {
        card: "12px",
      },
      boxShadow: {
        lift: "0 10px 30px -12px rgb(0 0 0 / 0.7), 0 0 0 1px hsl(262 83% 62% / 0.18)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(0)" } },
        "pop-in": { from: { opacity: "0", transform: "translateY(8px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "slide-in": "slide-in 200ms ease-out",
        "pop-in": "pop-in 180ms ease-out",
        shimmer: "shimmer 1.4s linear infinite",
      },
    },
  },
  plugins: [],
};
