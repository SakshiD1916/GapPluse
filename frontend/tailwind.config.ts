/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          royal: "#1D5CE6",
          blue: "#3B82F6",
          primary: "#1D4ED8",
          secondary: "#2563EB",
          navy: "#0F172A",
          slate: "#334155",
          muted: "#64748B",
        },
      },
      fontFamily: {
        display: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glass: "0 14px 40px -12px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255,255,255,0.7)",
        "glass-hover": "0 20px 50px -14px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255,255,255,0.85)",
        hub: "0 0 0 8px rgba(56, 189, 248, 0.22), 0 0 36px rgba(56, 189, 248, 0.65)",
      },
    },
  },
  plugins: [],
};
