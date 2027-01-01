import { createRoot } from "react-dom/client";
import { lazy, Suspense, useEffect, type ComponentType } from "react";
import { initPWA } from "@/lib/pwa";
import { bootAccount } from "@/lib/account";
import { usePathname } from "@/lib/router";
import { useDayKey } from "@/lib/useDayKey";
import { AppShell } from "@/components/layout/AppShell";
import { Skeleton } from "@/components/ui";

// Each screen is loaded the first time it's opened, so the app starts with a much smaller download.
// (The charts, the chat and the word library only arrive with the screens that use them.)
const Dashboard = lazy(() => import("@/pages/page"));
const DailyWord = lazy(() => import("@/pages/daily-word/page"));
const Vocabulary = lazy(() => import("@/pages/vocabulary/page"));
const Interview = lazy(() => import("@/pages/interview/page"));
const Grammar = lazy(() => import("@/pages/grammar/page"));
const GrammarLesson = lazy(() => import("@/pages/grammar/[id]/page"));
const Phrases = lazy(() => import("@/pages/phrases/page"));
const Tutor = lazy(() => import("@/pages/tutor/page"));
const Improve = lazy(() => import("@/pages/improve/page"));
const Revision = lazy(() => import("@/pages/revision/page"));
const Sort = lazy(() => import("@/pages/sort/page"));
const Progress = lazy(() => import("@/pages/progress/page"));
const Settings = lazy(() => import("@/pages/settings/page"));

initPWA();
bootAccount();

const ROUTES: Record<string, ComponentType> = {
  "/": Dashboard,
  "/daily-word": DailyWord,
  "/vocabulary": Vocabulary,
  "/interview": Interview,
  "/grammar": Grammar,
  "/phrases": Phrases,
  "/tutor": Tutor,
  "/improve": Improve,
  "/revision": Revision,
  "/sort": Sort,
  "/progress": Progress,
  "/settings": Settings,
};

function Router() {
  const path = usePathname();
  useDayKey(); // re-render the current screen when the date changes (streaks, due revisions, today's word)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  const Page = /^\/grammar\/[^/]+$/.test(path) ? GrammarLesson : ROUTES[path] ?? Dashboard;
  return (
    <Suspense fallback={<div className="space-y-4" aria-busy="true"><Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /></div>}>
      <Page key={path} />
    </Suspense>
  );
}

createRoot(document.getElementById("root")!).render(
  <AppShell>
    <Router />
  </AppShell>
);
