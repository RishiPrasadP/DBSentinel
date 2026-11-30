/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        theme: {
          base: "var(--bg-base)",
          sidebar: "var(--bg-sidebar)",
          card: "var(--bg-card)",
          subtle: "var(--bg-subtle)",
          hover: "var(--bg-hover)",
          border: "var(--border-color)",
          "border-subtle": "var(--border-subtle)",
          primary: "var(--color-primary)",
          "primary-hover": "var(--color-primary-hover)",
          "primary-subtle": "var(--color-primary-subtle)",
          success: "var(--color-success)",
          warning: "var(--color-warning)",
          critical: "var(--color-critical)",
          text: "var(--text-primary)",
          muted: "var(--text-muted)",
          subtleText: "var(--text-subtle)",
        },
        // Semantic Observability Palette
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          900: '#1e3a8a',
          navy: '#0b1220',
          darkCard: '#151f30',
          darkBorder: '#253247',
        },
        // Stitch design system tokens mapped to adapt to dark/light variables
        surface: "var(--bg-base)",
        "surface-container-lowest": "var(--bg-card)",
        "surface-container-low": "var(--bg-subtle)",
        "surface-container": "var(--bg-subtle)",
        "surface-container-high": "var(--bg-hover)",
        "on-surface": "var(--text-primary)",
        "on-surface-variant": "var(--text-muted)",
        outline: "var(--text-subtle)",
        "outline-variant": "var(--border-color)",
        primary: "var(--text-primary)",
        "primary-container": "var(--bg-card)",
        secondary: "var(--color-primary)",
        "secondary-container": "var(--color-primary-hover)",
        "secondary-fixed": "var(--color-primary-subtle)",
        error: "var(--color-critical)",
        "error-container": "rgba(239, 68, 68, 0.15)",
        "on-error-container": "var(--color-critical)",
        healthy: "var(--color-success)",
        warning: "var(--color-warning)",
        critical: "var(--color-critical)",
      },
      borderRadius: {
        "DEFAULT": "0.375rem",
        "sm": "0.25rem",
        "md": "0.5rem",
        "lg": "0.75rem",
        "xl": "1rem",
        "2xl": "1.25rem",
        "full": "9999px"
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
        card: "0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)",
        "card-hover": "0 10px 15px -3px rgba(0, 0, 0, 0.2), 0 4px 6px -4px rgba(0, 0, 0, 0.1)",
      }
    },
  },
  plugins: [],
}
