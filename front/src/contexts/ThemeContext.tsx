import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';

interface ThemeContextValue {
  isDark: boolean;
  toggleTheme: () => void;
  setDark: (value: boolean) => void;
}

let memoryIsDark = false;

const ThemeContext = createContext<ThemeContextValue>({
  isDark: false,
  toggleTheme: () => {},
  setDark: () => {},
});

const DARK_WEB_CSS = `
html[data-theme="dark"],
html[data-theme="dark"] body,
html[data-theme="dark"] #root {
  background-color: #0F172A !important;
  color: #F1F5F9 !important;
  color-scheme: dark;
}

/* Superficies claras principales -> modo oscuro */
html[data-theme="dark"] [style*="background-color: rgb(248, 250, 252)"],
html[data-theme="dark"] [style*="background-color: rgb(241, 245, 249)"],
html[data-theme="dark"] [style*="background-color: rgb(244, 247, 250)"] {
  background-color: #0F172A !important;
}

html[data-theme="dark"] [style*="background-color: rgb(255, 255, 255)"] {
  background-color: #1E293B !important;
}

/* Bordes claros -> bordes oscuros */
html[data-theme="dark"] [style*="border-color: rgb(226, 232, 240)"],
html[data-theme="dark"] [style*="border-color: rgb(203, 213, 225)"],
html[data-theme="dark"] [style*="border-bottom-color: rgb(226, 232, 240)"],
html[data-theme="dark"] [style*="border-top-color: rgb(226, 232, 240)"],
html[data-theme="dark"] [style*="border-bottom-color: rgb(241, 245, 249)"] {
  border-color: #334155 !important;
}

/* Textos oscuros -> textos claros */
html[data-theme="dark"] [style*="color: rgb(15, 23, 42)"],
html[data-theme="dark"] [style*="color: rgb(30, 41, 59)"],
html[data-theme="dark"] [style*="color: rgb(51, 65, 85)"] {
  color: #F1F5F9 !important;
}

html[data-theme="dark"] [style*="color: rgb(71, 85, 105)"],
html[data-theme="dark"] [style*="color: rgb(100, 116, 139)"] {
  color: #94A3B8 !important;
}

/* Inputs y selects HTML en modo oscuro */
html[data-theme="dark"] input,
html[data-theme="dark"] textarea,
html[data-theme="dark"] select {
  color: #F1F5F9 !important;
}

html[data-theme="dark"] select option {
  background-color: #1E293B !important;
  color: #F1F5F9 !important;
}
`;

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDarkState] = useState<boolean>(() => {
    if (Platform.OS === 'web') {
      try {
        const saved = localStorage.getItem('stocklimp_theme');
        if (saved === 'dark') {
          memoryIsDark = true;
          return true;
        }
        if (saved === 'light') {
          memoryIsDark = false;
          return false;
        }
      } catch {
        // ignore
      }
    }
    return memoryIsDark;
  });

  useEffect(() => {
    memoryIsDark = isDark;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        localStorage.setItem('stocklimp_theme', isDark ? 'dark' : 'light');
      } catch {
        // ignore
      }
      document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
      let styleEl = document.getElementById('stocklimp-dark-theme') as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'stocklimp-dark-theme';
        styleEl.textContent = DARK_WEB_CSS;
        document.head.appendChild(styleEl);
      }
    }
  }, [isDark]);

  const setDark = (value: boolean) => setIsDarkState(value);
  const toggleTheme = () => setIsDarkState((prev) => !prev);

  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme, setDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
