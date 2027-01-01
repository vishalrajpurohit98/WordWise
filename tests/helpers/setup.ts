// A minimal browser-like environment for the tests: localStorage, window events and navigator.onLine.
const store = new Map<string, string>();
const ls = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
};
Object.defineProperty(ls, "length", { get: () => store.size });
// Object.keys(localStorage) is used by the app to tidy old flags.
const storage = new Proxy(ls, { ownKeys: () => [...store.keys()], getOwnPropertyDescriptor: (_t, k) => (store.has(String(k)) ? { enumerable: true, configurable: true, value: store.get(String(k)) } : Reflect.getOwnPropertyDescriptor(ls, k)) });

const g = globalThis as any;
const events = new EventTarget();
g.localStorage = storage;
g.window = g;
g.addEventListener = events.addEventListener.bind(events);
g.removeEventListener = events.removeEventListener.bind(events);
g.dispatchEvent = events.dispatchEvent.bind(events);
Object.defineProperty(g, "navigator", { value: { onLine: true, userAgent: "node" }, configurable: true, writable: true });
g.location = { hostname: "localhost", href: "http://localhost/" };
g.document = { addEventListener() {}, removeEventListener() {} };
