// Tiny hash router (works on GitHub Pages without server rewrites).
import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
const getHash = () => window.location.hash || "#/";

export function parseHash(hash = getHash()) {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path: path || "/", query };
}

function useHash() {
  return useSyncExternalStore(subscribe, getHash, () => "#/");
}

export function usePathname() {
  return parseHash(useHash()).path;
}

export function useSearchParams() {
  return new URLSearchParams(parseHash(useHash()).query);
}

export function useParams<T extends Record<string, string>>(): T {
  const { path } = parseHash(useHash());
  const m = path.match(/^\/grammar\/([^/]+)$/);
  return (m ? { id: decodeURIComponent(m[1]) } : {}) as T;
}

export function navigate(url: string, replace = false) {
  const target = "#" + (url.startsWith("/") ? url : "/" + url);
  if (replace) {
    history.replaceState(null, "", target);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = target;
  }
}

export function useRouter() {
  return {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
    back: () => history.back(),
  };
}
