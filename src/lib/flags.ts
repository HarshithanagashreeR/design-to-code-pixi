// Judge Mode / demo workspace is off unless VITE_ENABLE_DEMO=true at build time.
export const DEMO_ENABLED = import.meta.env.VITE_ENABLE_DEMO === "true";
