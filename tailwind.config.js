import plugin from "tailwindcss/plugin";

/**
 * ONUS art direction "Pirate Signal": warm press-black, cream paper and two inks
 * (acid for actions, flare for live, loved and sealed). Token names are the old ones,
 * remapped, so the whole site moved at once. See /mnt/project-files/onus/design/direction.md.
 */
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0E0D0B",
          900: "#15140F",
          850: "#1B1A15",
          800: "#23211B",
          700: "#2D2A22",
          600: "#3B382E",
          500: "#4E4A3E",
        },
        fg: { DEFAULT: "#F3EEE2", soft: "#D9D2C2", muted: "#B3AB99", subtle: "#9A927F" },
        accent: {
          DEFAULT: "#D7FF3F",
          hover: "#C4EE2B",
          /* Text on any acid, flare, paper or riso fill. White on acid is 1.01:1, never use it. */
          fg: "#0E0D0B",
          text: "#D7FF3F",
          soft: "rgb(215 255 63 / 0.12)",
          ring: "#D7FF3F",
        },
        flare: { DEFAULT: "#FF5AA8", text: "#FF7DBA", soft: "rgb(255 90 168 / 0.14)" },
        paper: "#F3EEE2",
        riso: { acid: "#D7FF3F", flare: "#FF5AA8", sky: "#7CC8FF", tangerine: "#FF8A3D", lilac: "#C9A7FF", paper: "#F3EEE2" },
        /* Borders of form controls: 3:1 or better on every ink background (WCAG 1.4.11). */
        line: "#7D7563",
        success: "#5FE3B4",
        warn: "#FFC04D",
        danger: "#FF7466",
      },
      fontFamily: {
        display: ['"Archivo Variable"', "Archivo", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Archivo Variable"', "Archivo", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        "display-xl": ["clamp(3rem, 1.6rem + 6.4vw, 7.5rem)", { lineHeight: "0.86", letterSpacing: "-0.01em" }],
        "display-l": ["clamp(2.25rem, 1.5rem + 3.2vw, 4.5rem)", { lineHeight: "0.9", letterSpacing: "-0.01em" }],
        label: ["0.75rem", { lineHeight: "1rem", letterSpacing: "0.08em" }],
      },
      maxWidth: { container: "1120px" },
      minWidth: { 6: "1.5rem" },
      /* Print is sharp: the old soft radii are remapped so every rounded-lg button and panel squares up at once. */
      borderRadius: { md: "3px", lg: "4px", xl: "6px", "2xl": "8px", "3xl": "10px", card: "6px", cut: "22px 4px 22px 4px", "cut-sm": "12px 3px 12px 3px" },
      boxShadow: {
        print: "3px 3px 0 0 #FF5AA8",
        "print-lg": "5px 5px 0 0 #FF5AA8",
        lift: "0 0 0 1px #7D7563",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "slide-in": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(0)" } },
        "pop-in": { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "0%": { backgroundPosition: "-400px 0" }, "100%": { backgroundPosition: "400px 0" } },
        misregister: {
          "0%": { textShadow: "3px 2px 0 rgb(255 90 168 / .8), -3px -2px 0 rgb(215 255 63 / .8)" },
          "100%": { textShadow: "0 0 0 transparent, 0 0 0 transparent" },
        },
        "plate-misregister": {
          "0%": { filter: "drop-shadow(4px 3px 0 rgb(255 90 168 / .85)) drop-shadow(-4px -3px 0 rgb(215 255 63 / .85))" },
          "100%": { filter: "drop-shadow(0 0 0 transparent) drop-shadow(0 0 0 transparent)" },
        },
        eq: { "0%": { transform: "scaleY(.25)" }, "100%": { transform: "scaleY(1)" } },
        ticker: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        stamp: {
          "0%": { opacity: "0", transform: "scale(1.25) rotate(-8deg)" },
          "100%": { opacity: "1", transform: "scale(1) rotate(-2deg)" },
        },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "slide-in": "slide-in 200ms ease-out",
        "pop-in": "pop-in 180ms ease-out",
        shimmer: "shimmer 1.4s linear infinite",
        misregister: "misregister 260ms steps(3) 1",
        "plate-misregister": "plate-misregister 260ms steps(3) 1",
        eq: "eq 1.1s ease-in-out infinite alternate",
        ticker: "ticker var(--ticker-duration, 60s) linear infinite",
        stamp: "stamp 220ms cubic-bezier(.2,1.4,.4,1) both",
      },
    },
  },
  plugins: [
    plugin(({ addVariant, addUtilities }) => {
      // Written as &:where(html... *) rather than "html... &" so the variants stack (moving:bold:hover:...)
      // on one element instead of asking for an html inside an html. :where keeps specificity flat.
      // Animations only when nobody asked for less motion (OS setting or the Display panel).
      addVariant("moving", '@media (prefers-reduced-motion: no-preference) { &:where(html:not([data-motion="reduce"]) *) }');
      // Decoration only in the bold default look.
      addVariant("bold", "&:where(html:not([data-simple]) *)");
      addVariant("simple", "&:where(html[data-simple] *)");
      addUtilities({
        ".stretch-62": { fontStretch: "62%" },
        ".stretch-70": { fontStretch: "70%" },
        ".stretch-75": { fontStretch: "75%" },
        ".stretch-87": { fontStretch: "87.5%" },
        ".stretch-100": { fontStretch: "100%" },
      });
    }),
  ],
};
