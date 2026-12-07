import "@testing-library/jest-dom/vitest";

// Keep automated tests isolated from any live SUPABASE_SERVICE_ROLE_KEY in local .env
delete process.env["SUPABASE_SERVICE_ROLE_KEY"];

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
