import { claims } from "@repo/knowledge-base";
import { mechanismClaims } from "@repo/knowledge-base/mechanisms";
import { networkClaims } from "@repo/knowledge-base/network";
import { predictionClaims } from "@repo/knowledge-base/predictions";
import { siteClaims } from "@repo/knowledge-base/sites";

// Load this module on demand in the browser. Most visits never open a source.
export const allClaims = {
  ...claims,
  ...networkClaims,
  ...siteClaims,
  ...mechanismClaims,
  ...predictionClaims,
};
