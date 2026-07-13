"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Theme = "light" | "dark" | "system";

interface ThemeContextValue {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
}

interface ThemeProviderProps {
  children: ReactNode;
  attribute?: "class";
  defaultTheme?: Theme;
  enableSystem?: boolean;
  storageKey?: string;
}

const FALLBACK_THEME_CONTEXT: ThemeContextValue = {
  theme: "system",
  resolvedTheme: "light",
  setTheme: () => {
    // no-op fallback so consumers never hard-crash outside the provider
  },
};

const ThemeContext = createContext<ThemeContextValue>(FALLBACK_THEME_CONTEXT);

function systemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveTheme(theme: Theme, enableSystem: boolean): "light" | "dark" {
  if (theme === "system" && enableSystem) return systemTheme();
  return theme === "dark" ? "dark" : "light";
}

function applyTheme(attribute: "class", resolvedTheme: "light" | "dark") {
  const root = document.documentElement;
  if (attribute === "class") {
    root.classList.toggle("dark", resolvedTheme === "dark");
  }
  root.style.colorScheme = resolvedTheme;
}

function initialTheme(defaultTheme: Theme, enableSystem: boolean, storageKey: string): Theme {
  if (typeof window === "undefined") {
    return enableSystem ? defaultTheme : defaultTheme === "system" ? "light" : defaultTheme;
  }
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return enableSystem ? stored : stored === "system" ? "light" : stored;
    }
  } catch {
    // ignore storage failures
  }
  return enableSystem ? defaultTheme : defaultTheme === "system" ? "light" : defaultTheme;
}

/**
 * Minimal local theme provider for light/dark/system, without rendering an
 * inline <script> in the React tree (which React 19 warns about).
 */
export function ThemeProvider({
  children,
  attribute = "class",
  defaultTheme = "system",
  enableSystem = true,
  storageKey = "theme",
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(() =>
    initialTheme(defaultTheme, enableSystem, storageKey),
  );
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">(() =>
    resolveTheme(initialTheme(defaultTheme, enableSystem, storageKey), enableSystem),
  );

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      const next = resolveTheme(theme, enableSystem);
      setResolvedTheme(next);
      applyTheme(attribute, next);
    };

    update();
    media.addEventListener("change", update);
    return () => {
      media.removeEventListener("change", update);
    };
  }, [attribute, enableSystem, theme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      const value = event.newValue;
      if (value === "light" || value === "dark" || value === "system") {
        setThemeState(enableSystem ? value : value === "system" ? "light" : value);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, [enableSystem, storageKey]);

  const setTheme = useCallback(
    (next: Theme) => {
      const normalized = enableSystem ? next : next === "system" ? "light" : next;
      setThemeState(normalized);
      try {
        window.localStorage.setItem(storageKey, normalized);
      } catch {
        // ignore storage failures
      }
    },
    [enableSystem, storageKey],
  );

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
