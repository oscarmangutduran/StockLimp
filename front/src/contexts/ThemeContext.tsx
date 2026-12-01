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

const BASE_DARK_CSS = `
html[data-theme="dark"],
html[data-theme="dark"] body,
html[data-theme="dark"] #root {
  background-color: #0F172A !important;
  color: #F1F5F9 !important;
  color-scheme: dark;
}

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

function parseRgb(color: string): [number, number, number, number] | null {
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return [
    parseInt(m[1], 10),
    parseInt(m[2], 10),
    parseInt(m[3], 10),
    m[4] !== undefined ? parseFloat(m[4]) : 1,
  ];
}

function isNeutral(r: number, g: number, b: number, maxSpread = 28): boolean {
  return Math.max(r, g, b) - Math.min(r, g, b) <= maxSpread;
}

function buildDynamicDarkCss(): string {
  if (typeof document === 'undefined') return BASE_DARK_CSS;

  const rules: string[] = [BASE_DARK_CSS];
  const seen = new Set<string>();

  for (let i = 0; i < document.styleSheets.length; i++) {
    const sheet = document.styleSheets[i];
    const ownerNode = sheet.ownerNode as HTMLElement | null;
    if (ownerNode?.id === 'stocklimp-dark-theme') continue;

    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }

    for (let j = 0; j < cssRules.length; j++) {
      const rule = cssRules[j] as CSSStyleRule;
      if (!rule || rule.type !== CSSRule.STYLE_RULE || !rule.selectorText || !rule.style) continue;

      const sel = rule.selectorText.trim();
      // Solo reglas atómicas generadas por React Native Web (clases)
      if (!sel.startsWith('.')) continue;

      const bg = rule.style.backgroundColor;
      if (bg) {
        const rgb = parseRgb(bg);
        if (rgb) {
          const [r, g, b, a] = rgb;
          const lum = (r + g + b) / 3;
          // Fondos blancos o grises muy claros neutrales (sin tocar colores de marca ni badges)
          if (a >= 0.85 && isNeutral(r, g, b, 24) && lum >= 235) {
            const target = lum >= 252 ? '#1E293B' : '#0F172A';
            const key = `bg:${sel}`;
            if (!seen.has(key)) {
              seen.add(key);
              rules.push(`html[data-theme="dark"] ${sel} { background-color: ${target} !important; }`);
            }
          }
        }
      }

      const color = rule.style.color;
      if (color) {
        const rgb = parseRgb(color);
        if (rgb) {
          const [r, g, b, a] = rgb;
          const lum = (r + g + b) / 3;
          // Textos oscuros/grises neutrales -> textos claros legibles
          if (a >= 0.8 && isNeutral(r, g, b, 36) && lum <= 135) {
            const target = lum <= 65 ? '#F1F5F9' : '#CBD5E1';
            const key = `c:${sel}`;
            if (!seen.has(key)) {
              seen.add(key);
              rules.push(`html[data-theme="dark"] ${sel} { color: ${target} !important; }`);
            }
          }
        }
      }

      const borderProps = [
        'borderColor',
        'borderTopColor',
        'borderBottomColor',
        'borderLeftColor',
        'borderRightColor',
      ] as const;

      for (const prop of borderProps) {
        const bc = rule.style[prop];
        if (!bc) continue;
        const rgb = parseRgb(bc);
        if (rgb) {
          const [r, g, b, a] = rgb;
          const lum = (r + g + b) / 3;
          if (a >= 0.8 && isNeutral(r, g, b, 28) && lum >= 195) {
            const cssProp = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
            const key = `${cssProp}:${sel}`;
            if (!seen.has(key)) {
              seen.add(key);
              rules.push(`html[data-theme="dark"] ${sel} { ${cssProp}: #334155 !important; }`);
            }
          }
        }
      }
    }
  }

  return rules.join('\n');
}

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
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    try {
      localStorage.setItem('stocklimp_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }

    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

    const syncStyles = () => {
      let styleEl = document.getElementById('stocklimp-dark-theme') as HTMLStyleElement | null;
      if (!isDark) {
        if (styleEl) styleEl.textContent = '';
        return;
      }
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'stocklimp-dark-theme';
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = buildDynamicDarkCss();
    };

    syncStyles();

    if (!isDark) return;

    // Re-sincronizar cuando se montan nuevas pestañas o modales en React Native Web
    let timer: any = null;
    const scheduleSync = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(syncStyles, 80);
    };

    const observer = new MutationObserver(scheduleSync);
    const rnStyle = document.getElementById('react-native-stylesheet');
    if (rnStyle) {
      observer.observe(rnStyle, { childList: true, characterData: true, subtree: true });
    }
    observer.observe(document.head, { childList: true });

    // Un refresco breve tras el primer render para capturar clases recién inyectadas
    const initialTimer = setTimeout(syncStyles, 350);

    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
      clearTimeout(initialTimer);
    };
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
