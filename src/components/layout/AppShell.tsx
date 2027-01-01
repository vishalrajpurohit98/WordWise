import Link from "@/lib/router/Link";
import { usePathname } from "@/lib/router";
import { useEffect, useState } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "sonner";
import { Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import { AIStatusProvider, useAIStatus } from "@/store/aiStatus";
import { useHydrated, useStore } from "@/store/useStore";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui";
import { isActive, NAV, sectionOf } from "./nav";
import { InstallButton, SyncIndicator } from "./InstallAndSync";
import { AccountGate, AccountMenu } from "./AccountGate";
import { Welcome } from "./Welcome";
import { useReminderScheduler } from "@/lib/reminders";
import { fetchModels } from "@/lib/ai/groq";
import { useDayKey } from "@/lib/useDayKey";

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-1" aria-label="WordWise home">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-[15px] font-bold text-primary-fg">W</span>
      {!collapsed && <span className="text-[17px] font-semibold tracking-tight">WordWise</span>}
    </Link>
  );
}

function NavLinks({ collapsed }: { collapsed?: boolean }) {
  const current = sectionOf(usePathname());
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {NAV.map((section) => {
        const { href, label, icon: Icon } = section;
        const active = section === current;
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? label : undefined}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              collapsed && "justify-center px-0",
              active ? "bg-accent-soft text-primary dark:text-accent" : "text-muted hover:bg-subtle hover:text-ink"
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <button
      onClick={() => setTheme(dark ? "light" : "dark")}
      className="hidden h-9 w-9 place-items-center rounded-lg text-muted hover:bg-subtle hover:text-ink sm:grid"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

function AIPill() {
  const { configured, loading } = useAIStatus();
  if (loading) return <Skeleton className="h-7 w-28" />;
  return (
    <Link
      href="/settings"
      className={cn(
        "hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex",
        configured ? "border-success/30 bg-success/10 text-success" : "border-warn/30 bg-warn/10 text-warn"
      )}
      title={configured ? "AI features are on" : "AI is off. Daily words, lessons and revision still work. Add a Groq key to turn on the tutor and feedback."}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", configured ? "bg-success" : "bg-warn")} />
      {configured ? "AI connected" : "AI off"}
    </Link>
  );
}

function TopBar() {
  const page = sectionOf(usePathname());
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur lg:px-6">
      <div className="lg:hidden"><Logo collapsed /></div>
      <div className="min-w-0 flex-1 truncate text-sm font-medium text-muted">{page?.label}</div>
      <InstallButton />
      <AIPill />
      <SyncIndicator />
      <ThemeToggle />
      <AccountMenu />
    </header>
  );
}

/** The five sections, always one tap away on a phone. */
function MobileBottomNav() {
  const current = sectionOf(usePathname());
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
      {NAV.map((section) => {
        const { href, label, icon: Icon } = section;
        const active = section === current;
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]", active ? "text-primary dark:text-accent" : "text-muted")}>
            <Icon className="h-5 w-5" aria-hidden />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The screens inside the current section, as tabs at the top of the page. */
function SectionTabs() {
  const pathname = usePathname();
  const section = sectionOf(pathname);
  if (!section || section.tabs.length < 2) return null;
  return (
    <nav className="-mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 scrollbar-thin lg:mx-0 lg:px-0" aria-label={`${section.label} screens`}>
      {section.tabs.map((t) => {
        const active = isActive(pathname, t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium", active ? "border-primary text-primary dark:border-accent dark:text-accent" : "border-transparent text-muted hover:text-ink")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Fetch the model list once when AI is connected but we have no list yet. */
function useModelBootstrap(hydrated: boolean) {
  const { configured } = useAIStatus();
  const hasModels = useStore((s) => s.settings.models.length > 0);
  useEffect(() => {
    if (!hydrated || !configured || hasModels) return;
    fetchModels()
      .then((j) => useStore.getState().setModels(j.models, j.recommended))
      .catch(() => {});
  }, [hydrated, configured, hasModels]);
}

function Shell({ children }: { children: React.ReactNode }) {
  const hydrated = useHydrated();
  useModelBootstrap(hydrated);
  useReminderScheduler();

  // Housekeeping once the data has loaded and again each new day: summarise old activity
  // and archive old chats, so saved data stays well under the browser and sync limits.
  const day = useDayKey();
  useEffect(() => {
    if (hydrated) useStore.getState().tidyHistory();
  }, [hydrated, day]);

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem("ww-sidebar") === "collapsed");
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("ww-sidebar", c ? "open" : "collapsed");
      return !c;
    });
  };

  return (
    <div className="flex min-h-screen">
      <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface transition-[width] lg:flex", collapsed ? "w-[72px]" : "w-64")}>
        <div className={cn("flex h-14 items-center border-b border-line px-4", collapsed && "justify-center px-0")}>
          <Logo collapsed={collapsed} />
        </div>
        <div className="flex-1 overflow-y-auto p-3 scrollbar-thin">
          <NavLinks collapsed={collapsed} />
        </div>
        <button
          onClick={toggle}
          className={cn("m-3 flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted hover:bg-subtle hover:text-ink", collapsed && "justify-center px-0")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <><PanelLeftClose className="h-[18px] w-[18px]" /> Collapse</>}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 lg:px-8 lg:pb-10">
          <SectionTabs />
          {hydrated ? children : (
            <div className="space-y-4">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-40 w-full" />
              <div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
            </div>
          )}
        </main>
      </div>
      <MobileBottomNav />
      {hydrated && <Welcome />}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="ww-theme">
      <AIStatusProvider>
        <AccountGate>
          <Shell>{children}</Shell>
        </AccountGate>
        <Toaster position="top-right" richColors closeButton toastOptions={{ className: "font-sans" }} />
      </AIStatusProvider>
    </ThemeProvider>
  );
}
