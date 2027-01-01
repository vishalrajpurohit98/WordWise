// Stand-in for the toast library, so tests can run without a page.
export const toasts: string[] = [];
const f: any = (m: string) => toasts.push(m);
f.error = f; f.success = f;
export const toast = f;
export const Toaster = () => null;
