import { BarChart3, BookMarked, Bot, Briefcase, GraduationCap, LayoutDashboard, Library, MessagesSquare, PenLine, RotateCcw, Settings } from "lucide-react";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/daily-word", label: "Daily Word", icon: BookMarked },
  { href: "/vocabulary", label: "Vocabulary Library", icon: Library },
  { href: "/interview", label: "Interview Practice", icon: Briefcase },
  { href: "/grammar", label: "Grammar School", icon: GraduationCap },
  { href: "/phrases", label: "Professional Phrases", icon: MessagesSquare },
  { href: "/tutor", label: "AI Tutor", icon: Bot },
  { href: "/improve", label: "Improve My English", icon: PenLine },
  { href: "/revision", label: "Revision Centre", icon: RotateCcw },
  { href: "/progress", label: "My Progress", icon: BarChart3 },
  { href: "/settings", label: "AI Settings", icon: Settings },
] as const;

export const MOBILE_PRIMARY = ["/", "/daily-word", "/tutor", "/revision"];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
