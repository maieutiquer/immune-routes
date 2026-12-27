import type { discovery } from "./learning";

type Status = ReturnType<typeof discovery>;

// Same key on the network and in its lists. Keep the shape independent
// of the ring colour that identifies the biological category.
export function VisitMark({
  status,
  x = 0,
  y = 0,
  size = 16,
}: {
  status: Status;
  x?: number;
  y?: number;
  size?: number;
}) {
  if (!status) return null;
  const visited = status === "Visited";
  const unseen = status === "Unvisited";
  return (
    <svg
      aria-hidden="true"
      data-visit={status}
      x={x - size / 2}
      y={y - size / 2}
      width={size}
      height={size}
      viewBox="-10 -10 20 20"
      pointerEvents="none"
    >
      <circle r="9" fill="#0b1626" />
      {unseen ? (
        <circle r="5.8" fill="none" stroke="#cfdded" strokeWidth="2.4" />
      ) : (
        <>
          <circle r="8" fill={visited ? "#58e3cf" : "#ffce87"} />
          <path
            d={
              visited
                ? "M-4 0l3 3 5-6"
                : status === "New"
                  ? "M0-4v8M-4 0h8"
                  : "M0-4v4M0 4v.1"
            }
            fill="none"
            stroke="#0b1626"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function VisitLabel({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <span
      key={status}
      className="inline-flex items-center gap-1 align-middle text-xs font-medium tracking-normal text-secondary-foreground normal-case"
    >
      <VisitMark status={status} />
      {status}
    </span>
  );
}
