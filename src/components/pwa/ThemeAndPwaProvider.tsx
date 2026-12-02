import * as React from "react";

type ThemeMode = "light" | "dark";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface ThemeAndPwaContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  canInstallPwa: boolean;
  isIosSafariNeedsInstall: boolean;
  isStandalone: boolean;
  promptInstall: () => Promise<void>;
}

const ThemeAndPwaContext = React.createContext<ThemeAndPwaContextValue>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
  canInstallPwa: false,
  isIosSafariNeedsInstall: false,
  isStandalone: false,
  promptInstall: async () => {},
});

const THEME_STORAGE_KEY = "tellio.theme";

export function ThemeAndPwaProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemeMode>("light");
  const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = React.useState(false);
  const [isIosSafariNeedsInstall, setIsIosSafariNeedsInstall] = React.useState(false);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const initial: ThemeMode =
        saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light";
      setThemeState(initial);
      document.documentElement.classList.toggle("dark", initial === "dark");
    } catch {
      // Ignore storage access errors
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    setIsIosSafariNeedsInstall(isIos && !standalone);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  const setTheme = React.useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", mode === "dark");
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [theme, setTheme]);

  const promptInstall = React.useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setIsStandalone(true);
    }
  }, [deferredPrompt]);

  const value = React.useMemo<ThemeAndPwaContextValue>(
    () => ({
      theme,
      toggleTheme,
      setTheme,
      canInstallPwa: Boolean(deferredPrompt) && !isStandalone,
      isIosSafariNeedsInstall,
      isStandalone,
      promptInstall,
    }),
    [
      theme,
      toggleTheme,
      setTheme,
      deferredPrompt,
      isStandalone,
      isIosSafariNeedsInstall,
      promptInstall,
    ],
  );

  return <ThemeAndPwaContext.Provider value={value}>{children}</ThemeAndPwaContext.Provider>;
}

export function useThemeAndPwa() {
  return React.useContext(ThemeAndPwaContext);
}
