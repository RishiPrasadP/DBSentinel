import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';

export interface ThemeColors {
  background: string;
  sidebar: string;
  card: string;
  border: string;
  primary: string;
  success: string;
  warning: string;
  critical: string;
  textPrimary: string;
  textMuted: string;
  chartGrid: string;
  tooltipBg: string;
  tooltipBorder: string;
}

export const darkColors: ThemeColors = {
  background: '#0B1220',
  sidebar: '#101A2A',
  card: '#151F30',
  border: '#253247',
  primary: '#3B82F6',
  success: '#10B981',
  warning: '#F59E0B',
  critical: '#EF4444',
  textPrimary: '#F1F5F9',
  textMuted: '#94A3B8',
  chartGrid: '#1E293B',
  tooltipBg: '#151F30',
  tooltipBorder: '#253247',
};

export const lightColors: ThemeColors = {
  background: '#F5F7FB',
  sidebar: '#FFFFFF',
  card: '#FFFFFF',
  border: '#E2E8F0',
  primary: '#2563EB',
  success: '#10B981',
  warning: '#F59E0B',
  critical: '#EF4444',
  textPrimary: '#0F172A',
  textMuted: '#64748B',
  chartGrid: '#E2E8F0',
  tooltipBg: '#FFFFFF',
  tooltipBorder: '#E2E8F0',
};

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  isDark: boolean;
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  setTheme: () => {},
  isDark: true,
  colors: darkColors,
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('dbsentinel_theme') as ThemeMode;
    return saved || 'dark'; // Default to modern observability dark mode
  });

  const [isDark, setIsDark] = useState<boolean>(true);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const computeIsDark = () => {
      if (theme === 'system') {
        return mediaQuery.matches;
      }
      return theme === 'dark';
    };

    const resolvedDark = computeIsDark();
    setIsDark(resolvedDark);

    if (resolvedDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    localStorage.setItem('dbsentinel_theme', theme);

    const listener = () => {
      if (theme === 'system') {
        const sysDark = mediaQuery.matches;
        setIsDark(sysDark);
        if (sysDark) root.classList.add('dark');
        else root.classList.remove('dark');
      }
    };

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, [theme]);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
  };

  const colors = isDark ? darkColors : lightColors;

  return (
    <ThemeContext.Provider value={{ theme, setTheme, isDark, colors }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
