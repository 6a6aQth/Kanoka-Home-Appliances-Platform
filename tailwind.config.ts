import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        indigo: {
          950: "#0A0630",
          900: "#120C42",
          800: "#1B1456",
          700: "#271B6E",
          600: "#392A8C",
        },
        gold: {
          50: "#FBF7ED",
          100: "#F3E9CE",
          200: "#E6D3A0",
          300: "#D4C08A",
          400: "#C4AC72",
          500: "#B89A59",
          600: "#9C814A",
          700: "#7C6739",
        },
        ivory: "#F7F4EC",
        stone: {
          150: "#EDEAE1",
        },
        ink: "#100B24",
        moss: "#4A7A5D",
        rust: "#B4592F",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      backgroundImage: {
        "gold-foil": "linear-gradient(135deg, #E6D3A0 0%, #B89A59 45%, #7C6739 100%)",
        "indigo-plinth": "radial-gradient(120% 120% at 20% 0%, #271B6E 0%, #0A0630 60%)",
      },
      boxShadow: {
        plinth: "0 30px 60px -20px rgba(10,6,48,0.45)",
        gold: "0 0 0 1px rgba(184,154,89,0.35)",
      },
      letterSpacing: {
        wideish: "0.08em",
        widest2: "0.24em",
      },
      borderRadius: {
        "4xl": "2rem",
      },
    },
  },
  plugins: [],
};
export default config;
