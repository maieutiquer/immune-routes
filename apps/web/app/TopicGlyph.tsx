import {
  Artwork,
  hasArtwork,
  type PaletteName,
  palettes,
  usePaint,
} from "@repo/visualisations/Artwork";
import { memo } from "react";

import { amoeba, dendrites, gland, lobes } from "./glyph-shapes";
import { hasScene, TopicScene } from "./TopicScene";

// Stylised visual keys. Colours and counts of decorative particles are not
// quantitative, and similar lymphocytes are distinguished by colour and name.
function palette(id: string, kind: string): PaletteName {
  if (
    [
      "bcell",
      "plasma",
      "memory-b",
      "bcr",
      "mhc",
      "mhc-i",
      "microfold",
      "igg",
    ].includes(id)
  )
    return "lagoon";
  if (
    [
      "basophil",
      "mast-cell",
      "eosinophil",
      "macrophage",
      "adcc",
      "ige",
      "cd8",
      "malt",
    ].includes(id)
  )
    return "rose";
  if (
    [
      "dendritic",
      "cdc1",
      "cdc2",
      "pdc",
      "fdc",
      "langerhans",
      "mait",
      "treg",
      "th17",
      "iga",
      "peyer-patch",
    ].includes(id)
  )
    return "green";
  if (
    [
      "neutrophil",
      "monocyte",
      "ilc1",
      "th1",
      "inkt",
      "memory-t",
      "gamma-delta",
      "igd",
    ].includes(id)
  )
    return "iris";
  if (["nk", "ilc2", "th2"].includes(id)) return "honey";
  if (kind === "Cell" || kind === "Receptor") return "violet";
  if (kind === "Molecule" || kind === "Complex") return "honey";
  if (kind === "Organ" || kind === "Tissue") return "iris";
  return "lagoon";
}

function nucleusOf(id: string) {
  return Object.hasOwn(lobes, id) ? lobes[id as keyof typeof lobes] : null;
}
const branched = new Set(["cdc1", "cdc2", "dendritic", "fdc", "langerhans"]);
const granular = new Set([
  "mast-cell",
  "nk",
  "basophil",
  "eosinophil",
  "neutrophil",
  "cd8",
]);
const granules: Record<string, string> = {
  eosinophil: "#ffc4ac",
  basophil: "#6b3f9e",
};
const particles = Array.from({ length: 44 }, (_, i) => {
  const angle = i * 2.39996;
  const r = Math.sqrt(i + 1) * 5.35;
  return {
    x: Math.round(Math.cos(angle) * r),
    y: Math.round(Math.sin(angle) * r),
    size: 1.6 + (i % 4) * 0.52,
  };
});
// Keep the silhouette, colours and nucleus on a small glyph. Fine grain is
// invisible there, and the full map draws every topic at once.
const speckles = particles.filter((_, i) => i % 5 === 2);

function Cell({
  id,
  seed,
  body,
  nucleus,
  small,
}: {
  id: string;
  seed: number;
  body: string;
  nucleus: string;
  small: boolean;
}) {
  const branches = branched.has(id);
  const grain = granular.has(id);
  const plasma = id === "plasma";
  const lobed = nucleusOf(id);
  const halo = branches ? 0.63 : 1;
  const round =
    id === "macrophage"
      ? amoeba
      : branches
        ? dendrites
        : id === "microfold"
          ? gland
          : null;
  return (
    <>
      {round ? (
        <path
          d={round}
          fill={body}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      ) : (
        <>
          <circle r="42" fill={body} stroke="currentColor" strokeWidth="2" />
          <circle
            r="39"
            fill="none"
            stroke="#fff"
            strokeWidth="1.3"
            strokeOpacity=".36"
          />
          <circle
            r="44"
            strokeDasharray={seed % 2 === 0 ? "2 5" : "1 4"}
            stroke="currentColor"
            fill="none"
            opacity=".8"
            strokeWidth="2.5"
          />
        </>
      )}
      <g
        className="glyph-interior"
        transform={`rotate(${seed % 360}) scale(${halo})`}
      >
        {(small ? speckles : particles).map(({ x, y, size }, i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={(grain ? size * 1.3 : size * 0.74) * (small ? 1.6 : 1)}
            fill={
              i % 3 === 0 ? "#362250" : i % 3 === 1 ? "#ffffff" : "currentColor"
            }
            opacity={grain ? ".7" : ".43"}
          />
        ))}
        <g
          fill={nucleus}
          stroke="#efe2ff"
          strokeOpacity=".67"
          strokeWidth="1.25"
        >
          {lobed ? (
            <path d={lobed} />
          ) : (
            <circle
              cx={plasma ? -16 : -6}
              cy="3"
              r={plasma ? 17 : grain ? 18 : 24 + (seed % 5)}
            />
          )}
        </g>
        {!lobed && !small && (
          <g opacity=".45" fill="#c6a9ff">
            <circle r="5" cx="-13" cy="-4" />
            <circle r="2" cx="-18" cy="5" />
            <circle r="3" cx="-6" cy="9" />
          </g>
        )}
        {plasma &&
          [6, 11, 16, 21].map((x) => (
            <path
              key={x}
              d={`M${x}-22q17 19 0 44`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              opacity=".77"
            />
          ))}
        {grain &&
          particles
            .slice(5, 25)
            .filter((_, i) => !small || i % 3 === 0)
            .map(({ x, y }, i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                fill={granules[id] ?? "currentColor"}
                // Coarse granules can partly hide a basophil's nucleus (C-800).
                opacity={id === "basophil" ? ".85" : ".7"}
                r={
                  (id === "neutrophil" ? 1.5 : id === "basophil" ? 3.6 : 2.6) *
                  (small ? 1.4 : 1)
                }
              />
            ))}
      </g>
      <path
        d="M-24-20Q-11-34 7-30"
        fill="none"
        stroke="#fff"
        opacity=".4"
        strokeLinecap="round"
        strokeWidth="3.5"
      />
    </>
  );
}

function Protein({ id, body }: { id: string; body: string }) {
  const count = id === "igm" ? 5 : id === "dimeric-iga" ? 2 : 1;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {Array.from({ length: count }, (_, i) => (
        <g
          key={i}
          transform={`rotate(${(i * 360) / count}) scale(${count === 5 ? 0.47 : count === 2 ? 0.62 : 1}) translate(0 ${count > 1 ? -42 : 0})`}
        >
          <path
            d="M-31-31L-8-5Q-4 0-4 6V35M31-31 8-5Q4 0 4 6V35"
            stroke={body}
            strokeWidth="9"
          />
          <path
            d="M-33-19L-17-2M33-19 17-2"
            stroke="currentColor"
            strokeWidth="6"
          />
          <path d="M-32-32l6 7m58-7-6 7" stroke="#fef0bf" strokeWidth="8" />
          <path d="M-8 9H8" stroke="#fff" strokeWidth="2" opacity=".7" />
        </g>
      ))}
    </g>
  );
}

function Tissue({
  id,
  body,
  nucleus,
}: {
  id: string;
  body: string;
  nucleus: string;
}) {
  if (id === "marrow")
    return (
      <g transform="rotate(32)">
        <path
          d="M-31-22C-47-35-23-54-12-38L12-38C23-54 47-35 31-22Q21 0 31 22C47 35 23 54 12 38L-12 38C-23 54-47 35-31 22Q-21 0-31-22Z"
          fill="#f2d6ad"
          stroke="#fff1d2"
          strokeWidth="2"
        />
        <rect x="-15" y="-33" width="30" height="66" rx="14" fill={nucleus} />
        {particles
          .filter((p) => Math.abs(p.x) < 12 && Math.abs(p.y) < 28)
          .map(({ x, y }, i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="4"
              fill={i % 2 ? "#f8888c" : "#ffd094"}
            />
          ))}
      </g>
    );
  if (id === "thymus")
    return (
      <g fill={body} stroke="currentColor" strokeWidth="1.4">
        {[1, -1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <path d="M3-18Q3-53 20-39C32-27 25-19 36-8 S49 14 41 23C36 41 12 48 6 29Q0 17 3-18Z" />
            <path
              d="M17-25Q9-6 30 17T11 24"
              fill="none"
              stroke="#e0b0fc"
              strokeWidth="7"
              opacity=".75"
            />
          </g>
        ))}
      </g>
    );
  if (["epithelium", "malt", "peyer-patch"].includes(id))
    return (
      <g transform="rotate(-12)">
        {[-2, -1, 0, 1, 2].map((n) => (
          <g key={n} transform={`translate(${n * 17},${n * n * 2})`}>
            <rect
              x="-8"
              y="-28"
              width="16"
              height="46"
              rx="7"
              fill={body}
              stroke="currentColor"
            />
            <ellipse rx="5" ry="9" fill={nucleus} />
          </g>
        ))}
        <path
          d="M-42 32Q0 17 42 32"
          stroke="#faac99"
          strokeWidth="5"
          fill="none"
        />
      </g>
    );
  return (
    <>
      <path
        d={gland}
        fill={id === "spleen" ? "#b84569" : body}
        stroke="currentColor"
        strokeWidth="2"
      />
      {particles.slice(2, 20).map(({ x, y, size }, i) => (
        <circle
          key={i}
          cx={x * 1.2}
          cy={y * 1.3}
          r={size * 1.85}
          fill={id === "spleen" ? "#fee0be" : nucleus}
          opacity=".82"
          stroke="currentColor"
        />
      ))}
    </>
  );
}

const immunoglobulins = new Set([
  "igm",
  "igd",
  "igg",
  "iga",
  "ige",
  "dimeric-iga",
  "antibody",
  "fab-fc",
]);

const tissues = ["Tissue", "Organ"];
const tints = [
  "#65f7de",
  "#9dcfff",
  "#d9b2ff",
  "#ffd68a",
  "#ffb4bc",
  "#c5f8a5",
] as const;
const seedOf = (id: string) =>
  Array.from(id).reduce((sum, c) => sum + c.charCodeAt(0), 0);
// The halo around a glyph takes the colour of its rim.
export function glyphColour(id: string, kind: string) {
  return hasScene(id)
    ? tints[seedOf(id) % tints.length]!
    : palettes[palette(id, kind)][0];
}

// Frames keep neighbouring drawings apart in a crowd. The title beside each
// glyph names the topic, so neither the frame nor its colour is a key.
const frames: Record<string, string> = {
  Defence: "M0-47Q14-36 38-36V-2Q38 30 0 47Q-38 30-38-2V-36Q-14-36 0-47Z",
  Concept: "M-23-41H23L46 0L23 41H-23L-46 0Z",
  Location:
    "M-28-42H28Q42-42 42-28V28Q42 42 28 42H-28Q-42 42-42 28V-28Q-42-42-28-42Z",
};
const disc = "M0-44A44 44 0 0 1 0 44A44 44 0 0 1 0-44Z";

function Scene({ id, kind }: { id: string; kind: string }) {
  return (
    <g color={glyphColour(id, kind)} aria-hidden="true">
      <path
        d={frames[kind] ?? disc}
        fill="#10263b"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <g className="glyph-scene">
        <TopicScene id={id} />
      </g>
    </g>
  );
}

// The one drawing of a topic, wherever it appears. An unchanged glyph should
// not render again while its map is explored.
export const NetworkGlyph = memo(function NetworkGlyph({
  id,
  kind,
  small = false,
}: {
  id: string;
  kind: string;
  small?: boolean;
}) {
  const paint = usePaint();
  if (hasArtwork(id)) return <Artwork name={id} x={-49} y={-49} size={98} />;
  if (hasScene(id)) return <Scene id={id} kind={kind} />;
  const seed = seedOf(id);
  const colour = palette(id, kind);
  const body = paint(colour);
  const nucleus = paint("nucleus");
  return (
    <g color={palettes[colour][0]} aria-hidden="true">
      {kind === "Cell" ? (
        <Cell id={id} seed={seed} body={body} nucleus={nucleus} small={small} />
      ) : tissues.includes(kind) ? (
        <Tissue id={id} body={body} nucleus={nucleus} />
      ) : immunoglobulins.has(id) ? (
        <Protein id={id} body={body} />
      ) : (
        <g transform={`rotate(${seed % 360})`}>
          {particles
            // The membrane pore is a ring. Vary the other clusters a little.
            .slice(id === "mac" ? 6 : 0, id === "mac" ? 17 : 10 + (seed % 8))
            .map(({ x, y, size }, i) => (
              <circle
                key={i}
                cx={x * 1.7}
                cy={y * 1.7}
                r={size * 4.4}
                fill={body}
                stroke="currentColor"
                strokeOpacity=".7"
              />
            ))}
        </g>
      )}
    </g>
  );
});

// The same drawing in a list or on a button. The text beside it names it.
export function TopicGlyph({
  id,
  kind,
  size = 42,
}: {
  id: string;
  kind: string;
  size?: number;
}) {
  return (
    <svg
      className="topic-glyph"
      data-glyph={id}
      aria-hidden="true"
      focusable="false"
      viewBox="-54 -54 108 108"
      width={size}
      height={size}
    >
      <NetworkGlyph id={id} kind={kind} small={size < 64} />
    </svg>
  );
}
