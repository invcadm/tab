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
        paper: "#FFFFFF",
        surface: "#F7F8FA",
        cream: "#FFFFFF",
        ink: "#0B0D12",
        "ink-soft": "#1A1F29",
        muted: "#5B6472",
        line: "#E5E8EE",
        "line-strong": "#D4D9E3",
        accent: "#1B4DFF",
        "accent-ink": "#1039C4",
        "accent-bg": "#EEF2FF",
        "accent-soft": "#EEF2FF",
        green: "#0F8B5F",
        "green-soft": "#E8F5EF",
        positive: "#0F8B5F",
        "positive-bg": "#E8F5EF",
        amber: "#B54708",
        "amber-soft": "#FFF7ED",
        warning: "#B54708",
        "warning-bg": "#FFF7ED",
        red: "#D92D20",
        "red-soft": "#FEF3F2",
        danger: "#D92D20",
        "danger-bg": "#FEF3F2",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-inter)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "Liberation Mono",
          "Courier New",
          "monospace",
        ],
      },
      boxShadow: {
        raise:
          "0 1px 2px rgba(11,13,18,0.04), 0 8px 24px -12px rgba(11,13,18,0.14)",
        card:
          "0 1px 2px rgba(11,13,18,0.04), 0 8px 24px -12px rgba(11,13,18,0.14)",
        lift:
          "0 2px 4px rgba(11,13,18,0.05), 0 20px 48px -24px rgba(11,13,18,0.2)",
        ring: "0 0 0 1px rgba(11,13,18,0.06)",
      },
      borderRadius: {
        card: "14px",
        control: "10px",
        "4xl": "2rem",
      },
      letterSpacing: {
        tightest: "-0.045em",
      },
      maxWidth: {
        shell: "64rem",
        copy: "46ch",
      },
    },
  },
  plugins: [],
};

export default config;
