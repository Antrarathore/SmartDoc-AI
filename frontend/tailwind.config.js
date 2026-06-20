/** Tailwind theme values match the requested SmartDoc AI color palette. */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        smartBg: "#0f172a",
        smartCard: "#1e293b",
        smartPrimary: "#6366f1",
        smartSecondary: "#8b5cf6",
        smartText: "#f8fafc",
        smartMuted: "#94a3b8",
      },
      fontFamily: {
        poppins: ["Poppins", "sans-serif"],
      },
      boxShadow: {
        glow: "0 18px 60px rgba(99, 102, 241, 0.22)",
      },
    },
  },
  plugins: [],
};
