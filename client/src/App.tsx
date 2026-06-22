import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { useState, useEffect } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import HistoryPage from "./pages/HistoryPage";
import { LocaleContext, detectLocale, loadUi } from "./lib/i18n";
import type { Locale, TranslationDict } from "./lib/i18n";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/history"} component={HistoryPage} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [locale, setLocale] = useState<Locale>("zh-CN");
  const [ui, setUi] = useState<TranslationDict>({});

  useEffect(() => {
    const loc = detectLocale();
    setLocale(loc);
    loadUi(loc).then(setUi);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <LocaleContext.Provider value={{ locale, ui }}>
            <Toaster />
            <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
              <div style={{ flex: 1 }}>
                <Router />
              </div>
            </div>
          </LocaleContext.Provider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
