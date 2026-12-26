import type { Claim } from "@repo/knowledge-base";
import { useEffect, useState } from "react";

type Claims = Readonly<Record<string, Claim>>;
export type Evidence = Claims | "loading" | "failed";

// A direct link to the evidence arrives with its claims. Otherwise fetch the
// immutable chunk when a reader first asks for a source.
export function useClaims(initial: Claims | null, wanted: boolean): Evidence {
  const [evidence, setEvidence] = useState<Evidence>(initial ?? "loading");
  const missing = typeof evidence === "string";
  useEffect(() => {
    if (!wanted || !missing) return;
    let current = true;
    void import("./claims").then(
      ({ allClaims }) => current && setEvidence(allClaims),
      () => current && setEvidence("failed"),
    );
    return () => {
      current = false;
    };
  }, [wanted, missing]);
  return evidence;
}
