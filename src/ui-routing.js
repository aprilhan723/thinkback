export const PUBLIC_ROUTES = Object.freeze(["home", "privacy", "how-it-works"]);
export const APP_ROUTES = Object.freeze(["today", "practice", "companies", "decisions", "learn", "profile", "settings"]);

const ROUTE_ALIASES = Object.freeze({
  passport: "companies",
  decision: "decisions",
  review: "decisions",
  "decisions-saved": "decisions",
  publicHomeTitle: "home",
  privacyTitle: "privacy",
  howTitle: "how-it-works",
  todayTitle: "today",
  practiceTitle: "practice",
  companiesTitle: "companies",
  decisionsTitle: "decisions",
  learnTitle: "learn",
  profileTitle: "profile",
  settingsTitle: "settings",
});

export const ROUTE_TITLE_KEYS = Object.freeze({
  home: "landing.heading",
  privacy: "privacy.heading",
  "how-it-works": "how.heading",
  today: "nav.today",
  practice: "nav.practice",
  companies: "nav.companies",
  decisions: "nav.decisions",
  learn: "nav.learn",
  profile: "nav.profile",
  settings: "nav.settings",
});

export function hashRoute(hash) {
  return String(hash ?? "").replace(/^#/, "").split("?")[0] || "home";
}

export function routeQueryParam(hash, key) {
  const query = String(hash ?? "").replace(/^#/, "").split("?")[1] ?? "";
  return new URLSearchParams(query).get(key);
}

export function normalizeRoute(hash) {
  const candidate = hashRoute(hash);
  const route = ROUTE_ALIASES[candidate] ?? candidate;
  return PUBLIC_ROUTES.includes(route) || APP_ROUTES.includes(route) ? route : "home";
}

export function isApplicationRoute(route) {
  return APP_ROUTES.includes(route);
}

export function decisionSubview(hash) {
  const candidate = hashRoute(hash);
  return candidate === "review" || candidate === "decisions-saved" ? "saved" : "new";
}
