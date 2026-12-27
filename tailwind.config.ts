import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17243a",
        muted: "#77849a",
        brand: "#3567e8",
        canvas: "#f5f7fb",
      },
      boxShadow: {
        card: "0 2px 12px rgba(30, 50, 90, 0.045)",
      },
    },
  },
  plugins: [],
};

export default config;
