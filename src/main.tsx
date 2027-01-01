import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { installBrowserApi } from "@/lib/ai/localApi";
import { initPWA } from "@/lib/pwa";
import { bootAccount } from "@/lib/account";
import { usePathname } from "@/lib/router";
import { useDayKey } from "@/lib/useDayKey";
import { AppShell } from "@/components/layout/AppShell";
import Dashboard from "@/pages/page";
import DailyWord from "@/pages/daily-word/page";
import Vocabulary from "@/pages/vocabulary/page";
import Interview from "@/pages/interview/page";
import Grammar from "@/pages/grammar/page";
import GrammarLesson from "@/pages/grammar/[id]/page";
import Phrases from "@/pages/phrases/page";
import Tutor from "@/pages/tutor/page";
import Improve from "@/pages/improve/page";
import Revision from "@/pages/revision/page";
import Sort from "@/pages/sort/page";
import Progress from "@/pages/progress/page";
import Settings from "@/pages/settings/page";

installBrowserApi();
initPWA();
bootAccount();

const ROUTES: Record<string, () => JSX.Element> = {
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
  if (/^\/grammar\/[^/]+$/.test(path)) return <GrammarLesson key={path} />;
  const Page = ROUTES[path] ?? Dashboard;
  return <Page key={path} />;
}

createRoot(document.getElementById("root")!).render(
  <AppShell>
    <Router />
  </AppShell>
);
