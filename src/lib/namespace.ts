/**
 * Each signed-in Google account gets its own local data space in this browser,
 * so people sharing a device never see each other's progress. "guest" = no account.
 */
let current = "guest";

export const getNamespace = () => current;
export const setNamespace = (ns: string) => {
  current = ns;
};
export const dataKey = (ns = current) => (ns === "guest" ? "wordwise-data" : `wordwise-data-u-${ns}`);
export const groqKeyName = (ns = current) => (ns === "guest" ? "ww-groq-key" : `ww-groq-key-u-${ns}`);
export const syncMetaKey = (ns = current) => `ww-sync-meta-u-${ns}`;

/** Set by the account controller so the Groq key can follow the user to other devices. */
export const accountHooks: { onGroqKeyChange?: (key: string | null) => void } = {};

export function emitAccountChanged() {
  window.dispatchEvent(new Event("ww-account-changed"));
}
