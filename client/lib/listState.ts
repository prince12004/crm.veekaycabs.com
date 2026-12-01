// The lead lists keep page, search and filters in the URL so returning from a
// lead lands back on the same view. The last URL of each list is remembered
// here so the lead page's "Back" and post-action returns go to that exact view.
const KEYS = { leads: "crm_last_leads_url", lost: "crm_last_lost_url" } as const;
const LAST_LIST = "crm_last_list";
type ListName = keyof typeof KEYS;

export function rememberListUrl(list: ListName, url: string) {
  try {
    sessionStorage.setItem(KEYS[list], url);
    sessionStorage.setItem(LAST_LIST, list);
  } catch { /* private mode */ }
}

// The list the user most recently had open, for "Back" from a lead.
export function lastList(): { name: ListName; url: string; label: string } {
  let name: ListName = "leads";
  try { if (sessionStorage.getItem(LAST_LIST) === "lost") name = "lost"; } catch { /* private mode */ }
  return { name, url: lastListUrl(name), label: name === "lost" ? "Back to Lost Leads" : "Back to Leads" };
}

export function lastListUrl(list: ListName) {
  const fallback = list === "lost" ? "/lost-leads" : "/leads";
  try { return sessionStorage.getItem(KEYS[list]) || fallback; } catch { return fallback; }
}
