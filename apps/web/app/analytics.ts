export const captureURL = "https://us.i.posthog.com/i/v0/e/";

export type Analytics = {
  token: string;
  environment: "production" | "staging" | "local";
};
type EventName =
  | "atlas_opened"
  | "journey_started"
  | "quiz_viewed"
  | "quiz_submitted"
  | "evidence_opened"
  | "browser_error";

export const consentKey = "immune-routes:usage-v1";

export function privacySignal() {
  return (
    navigator.doNotTrack === "1" ||
    navigator.doNotTrack === "yes" ||
    ("globalPrivacyControl" in navigator &&
      navigator.globalPrivacyControl === true)
  );
}

// Undefined when the browser blocks storage. Nothing is sent then either.
function optedIn() {
  try {
    if (privacySignal()) {
      // A privacy signal withdraws an earlier choice, even if later disabled.
      localStorage.removeItem(consentKey);
      return false;
    }
    return localStorage.getItem(consentKey) === "true";
  } catch {
    return undefined;
  }
}

// One funnel per consenting document lifetime. The random ID never goes to
// storage. Only bounded event names cross this boundary, never user input.
export function createVisit({ token, environment }: Analytics) {
  const sent = new Set<EventName>();
  let id: string | undefined;
  return (event: EventName) => {
    if (sent.has(event) || !optedIn()) return;
    sent.add(event);
    try {
      id ??= crypto.randomUUID();
      void fetch(captureURL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        body: JSON.stringify({
          api_key: token,
          distinct_id: id,
          event,
          properties: {
            environment,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        }),
      }).catch(() => {});
    } catch {
      // A blocked browser API must never interrupt the lesson or cause retries.
    }
  };
}

export type Visit = ReturnType<typeof createVisit>;
let current: Visit | null = null;
let blocked = false;

export function saveConsent(share: boolean) {
  // If storage fails here, an earlier opt-in can survive in it. Stay off in
  // this page until the reader makes a choice that is saved.
  blocked = true;
  if (share) localStorage.setItem(consentKey, "true");
  else localStorage.removeItem(consentKey);
  blocked = false;
}

// The atlas, a failed drawing and the error page share one visit, so an event
// still leaves at most once per opt-in. Withdrawing consent ends it. Storage
// that fails for a moment does not.
export function currentVisit(config: Analytics | null) {
  const allowed = !blocked && optedIn();
  if (allowed === false) current = null;
  return config && allowed ? (current ??= createVisit(config)) : null;
}
