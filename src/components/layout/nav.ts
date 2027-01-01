import { BookMarked, GraduationCap, Home, MessagesSquare, UserRound } from "lucide-react";

/**
 * Five sections. Each one groups a few related screens, shown as tabs at the top of the page.
 * `href` is where the section opens.
 */
export const NAV = [
  {
    href: "/",
    label: "Today",
    icon: Home,
    tabs: [
      { href: "/", label: "Overview" },
      { href: "/daily-word", label: "Today's word" },
    ],
  },
  {
    href: "/vocabulary",
    label: "Words",
    icon: BookMarked,
    tabs: [
      { href: "/vocabulary", label: "My words" },
      { href: "/revision", label: "Revision" },
      { href: "/sort", label: "Sort new words" },
    ],
  },
  {
    href: "/grammar",
    label: "Learn",
    icon: GraduationCap,
    tabs: [
      { href: "/grammar", label: "Grammar" },
      { href: "/phrases", label: "Phrases" },
    ],
  },
  {
    href: "/tutor",
    label: "Practise",
    icon: MessagesSquare,
    tabs: [
      { href: "/tutor", label: "AI tutor" },
      { href: "/improve", label: "Fix a sentence" },
      { href: "/interview", label: "Interview" },
    ],
  },
  {
    href: "/progress",
    label: "Me",
    icon: UserRound,
    tabs: [
      { href: "/progress", label: "Progress" },
      { href: "/settings", label: "Settings" },
    ],
  },
] as const;

export type NavSection = (typeof NAV)[number];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

/** The section a path belongs to (its own tab, or a page under one, such as a grammar lesson). */
export function sectionOf(pathname: string): NavSection | undefined {
  return NAV.find((s) => s.tabs.some((t) => isActive(pathname, t.href)));
}
