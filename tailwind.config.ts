import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Noto Sans JP Variable', 'Noto Sans JP', 'sans-serif'],
        display: ['Noto Sans JP Variable', 'Noto Sans JP', 'sans-serif'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        // FlowLog custom colors
        flow: {
          "gradient-start": "hsl(var(--flow-gradient-start))",
          "gradient-mid": "hsl(var(--flow-gradient-mid))",
          "gradient-end": "hsl(var(--flow-gradient-end))",
        },
        block: {
          bg: "hsl(var(--block-bg))",
          border: "hsl(var(--block-border))",
          shadow: "hsl(var(--block-shadow))",
        },
        timestamp: "hsl(var(--timestamp))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "2xl": "0.875rem",
        "3xl": "1rem",
      },
      boxShadow: {
        "flow": "0 4px 20px -4px hsl(var(--block-shadow) / 0.1)",
        "flow-lg": "0 8px 30px -8px hsl(var(--block-shadow) / 0.15)",
        "flow-xl": "0 20px 50px -12px hsl(var(--block-shadow) / 0.2)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "block-enter": {
          from: { opacity: "0", transform: "translateY(-20px) scale(0.95)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "shimmer": {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "slide-in-left": {
          from: { opacity: "0", transform: "translateX(30px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "slide-in-right": {
          from: { opacity: "0", transform: "translateX(-30px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "task-complete": {
          "0%": { transform: "scale(1)" },
          "30%": { transform: "scale(1.4)" },
          "50%": { transform: "scale(0.9)" },
          "70%": { transform: "scale(1.15)" },
          "100%": { transform: "scale(1)" },
        },
        "confetti-pop": {
          "0%": { transform: "rotate(var(--rotation)) translateY(0) scale(1)", opacity: "1" },
          "100%": { transform: "rotate(var(--rotation)) translateY(-16px) scale(0)", opacity: "0" },
        },
        "confetti-burst": {
          "0%": { 
            transform: "translate(-50%, -50%) rotate(0deg) scale(0)",
            opacity: "1"
          },
          "20%": {
            transform: "translate(calc(-50% + cos(var(--confetti-angle)) * var(--confetti-distance) * 0.5), calc(-50% + sin(var(--confetti-angle)) * var(--confetti-distance) * 0.5 - 10px)) rotate(calc(var(--confetti-rotation) * 0.3)) scale(1.2)",
            opacity: "1"
          },
          "100%": { 
            transform: "translate(calc(-50% + cos(var(--confetti-angle)) * var(--confetti-distance)), calc(-50% + sin(var(--confetti-angle)) * var(--confetti-distance) + 15px)) rotate(var(--confetti-rotation)) scale(0.6)",
            opacity: "0"
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "block-enter": "block-enter 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)",
        "fade-up": "fade-up 0.5s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "slide-up": "slide-up 0.4s ease-out",
        "shimmer": "shimmer 2s linear infinite",
        "slide-in-left": "slide-in-left 0.25s ease-out",
        "slide-in-right": "slide-in-right 0.25s ease-out",
        "task-complete": "task-complete 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)",
        "confetti-pop": "confetti-pop 0.5s ease-out forwards",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
