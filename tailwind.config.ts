import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F6F1E7",
        cream: "#FFFDF7",
        ink: "#17140F",
        "ink-soft": "#2B261E",
        muted: "#726A5C",
        line: "#E2DACB",
        "line-strong": "#CFC4B2",
        accent: "#E4572E",
        "accent-soft": "#FBE9E1",
        green: "#207A4F",
        "green-soft": "#E4F2E9",
        amber: "#A96B12",
        "amber-soft": "#FBF0D9",
        red: "#B3261E",
        "red-soft": "#FAE6E4",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-display)"],
        mono: ["var(--font-mono)"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(23,20,15,0.04), 0 18px 40px -24px rgba(23,20,15,0.22)",
        lift: "0 2px 0 rgba(23,20,15,0.05), 0 28px 60px -28px rgba(23,20,15,0.30)",
        ring: "0 0 0 1px rgba(23,20,15,0.06)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      letterSpacing: {
        tightest: "-0.045em",
      },
    },
  },
  plugins: [],
};

export default config;
