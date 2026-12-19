/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: { navy: "#0b1f33", cyan: "#32b7d8", slate: "#64748b" },
    },
  },
  plugins: [],
};
