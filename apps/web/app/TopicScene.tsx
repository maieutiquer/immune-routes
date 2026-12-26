import { type PaletteName, usePaint } from "@repo/visualisations/Artwork";
import type { ReactNode } from "react";

import { amoeba, dendrites, lobes } from "./glyph-shapes";

// Pictograms for topics without a body of their own, such as a process or an
// interaction. Each repeats the actors of its Mechanism view with a few plain
// shapes, because the full map shows all of them at once. Colours and counts
// are illustrative.
type Spot = { x?: number; y?: number; size?: number; turn?: number };
function at({ x = 0, y = 0, size = 1, turn = 0 }: Spot) {
  return `translate(${x} ${y}) rotate(${turn}) scale(${size})`;
}
const gold = "#ffd07e";
const coral = "#ff9aa4";
const mint = "#74f0db";
const sky = "#9dcfff";
const lilac = "#d9b2ff";

type CellShape = "round" | "branched" | "neutrophil" | "engulfing";
function Cell({
  paint = "lagoon",
  shape = "round",
  children,
  ...spot
}: Spot & { paint?: PaletteName; shape?: CellShape; children?: ReactNode }) {
  const fill = usePaint();
  const outline =
    shape === "branched" ? dendrites : shape === "engulfing" ? amoeba : null;
  return (
    <g transform={at(spot)}>
      {outline ? (
        <path d={outline} fill={fill(paint)} stroke="#fff" strokeWidth="2" />
      ) : (
        <circle r="42" fill={fill(paint)} stroke="#fff" strokeWidth="2.5" />
      )}
      {shape === "neutrophil" ? (
        <path d={lobes.neutrophil} fill={fill("nucleus")} stroke="#efe2ff" />
      ) : (
        <circle
          cx="-8"
          cy="4"
          r={outline ? 13 : 21}
          fill={fill("nucleus")}
          stroke="#efe2ff"
        />
      )}
      {children}
    </g>
  );
}

function Antigen(spot: Spot) {
  const fill = usePaint();
  return (
    <path
      transform={at(spot)}
      d="M-9-6C-10-15 1-18 5-11C13-15 19-6 13 0C20 7 11 16 4 11C-1 18-13 14-10 6C-18 3-17-5-9-6Z"
      fill={fill("honey")}
      stroke={gold}
      strokeWidth="1.5"
    />
  );
}

function Antibody({
  colour = mint,
  tip = gold,
  ...spot
}: Spot & { colour?: string; tip?: string }) {
  return (
    <g
      transform={at(spot)}
      fill="none"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0 27V3L-19-18M0 3L19-18" stroke={colour} />
      <path d="M-15-14L-19-18M15-14L19-18" stroke={tip} />
    </g>
  );
}

// Two rows of lipid heads.
function Membrane({ colour = sky, ...spot }: Spot & { colour?: string }) {
  return (
    <path
      transform={at(spot)}
      d="M-33-4H34M-33 4H34"
      stroke={colour}
      strokeWidth="6"
      strokeLinecap="round"
      strokeDasharray="0 7.4"
    />
  );
}

// MHC I has one membrane-spanning chain and MHC II has two (C-801).
function Groove({
  chains = 0,
  colour = mint,
  cargo = gold,
  ...spot
}: Spot & {
  chains?: 0 | 1 | 2 | undefined;
  colour?: string | undefined;
  cargo?: string | undefined;
}) {
  return (
    <g transform={at(spot)} fill="none" strokeLinecap="round">
      <path
        d={
          chains === 1
            ? "M-6 8V26"
            : chains === 2
              ? "M-6 8V26M6 8V26"
              : "M-5 10L-3 26H3L5 10Z"
        }
        stroke={colour}
        strokeWidth="5"
      />
      <path
        d="M-22-6Q-16-9-12 0Q0 12 12 0Q16-9 22-6L18 10Q0 20-18 10Z"
        fill="#17405a"
        stroke={colour}
        strokeWidth="3"
      />
      <path
        d="M-12-6Q0 1 12-6"
        stroke={cargo}
        strokeWidth="7"
        strokeDasharray="0 6.2"
      />
    </g>
  );
}

function Receptor({ colour = lilac, ...spot }: Spot & { colour?: string }) {
  return (
    <path
      transform={at(spot)}
      d="M-5-22V-6L-12 6M5-22V-6L12 6"
      fill="none"
      stroke={colour}
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

// A T-cell receptor above a presented peptide.
function Contact({
  chains,
  colour,
  cargo,
}: {
  chains?: 0 | 1 | 2;
  colour?: string;
  cargo?: string;
}) {
  return (
    <>
      <Membrane y={-31} size={0.8} colour={lilac} />
      <Receptor y={-9} />
      <Groove y={11} chains={chains} colour={colour} cargo={cargo} />
      <Membrane y={36} size={0.75} colour={colour ?? mint} />
    </>
  );
}

// Two membranes joined by a pair of surface proteins.
function Bridge({
  left = "#74f0db",
  right = lilac,
  shape,
}: {
  left?: string;
  right?: string;
  shape: "cup" | "plug" | "stop";
}) {
  return (
    <>
      <Membrane x={-31} turn={90} size={0.85} colour={left} />
      <Membrane x={31} turn={90} size={0.85} colour={right} />
      <g
        fill="none"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {shape === "cup" ? (
          <>
            <path d="M-24-11H-7M-24 11H-7" stroke={left} />
            <path d="M24-11H7M24 11H7" stroke={right} />
          </>
        ) : (
          <>
            <path d="M-24 0H-10M-4-11Q-15 0-4 11" stroke={left} />
            <path d="M24 0H7" stroke={right} />
          </>
        )}
      </g>
      {shape === "stop" && (
        <path
          d="M-9-30H9M0-39V-21"
          transform="rotate(45 0 -30)"
          stroke={coral}
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}
    </>
  );
}

// Every point is a dot with a round cap.
function Dots({
  d,
  colour = gold,
  size = 7,
}: {
  d: string;
  colour?: string;
  size?: number;
}) {
  return (
    <path
      d={d}
      fill="none"
      stroke={colour}
      strokeWidth={size}
      strokeLinecap="round"
    />
  );
}

function Bacterium({
  paint = "honey",
  ...spot
}: Spot & { paint?: PaletteName }) {
  const fill = usePaint();
  return (
    <g transform={at(spot)} stroke="#ffe2b0" strokeWidth="2">
      <path d="M22 2C32 2 29 12 38 8" fill="none" strokeLinecap="round" />
      <rect x="-24" y="-11" width="48" height="22" rx="11" fill={fill(paint)} />
    </g>
  );
}

function Virus(spot: Spot) {
  const fill = usePaint();
  return (
    <g transform={at(spot)} stroke={coral}>
      <circle
        r="14"
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="0 10.99"
      />
      <circle r="10" fill={fill("rose")} strokeWidth="2" />
    </g>
  );
}

// A dying cell breaks into membrane-bound pieces.
function Fragments({
  paint = "violet",
  ...spot
}: Spot & { paint?: PaletteName }) {
  const fill = usePaint();
  return (
    <g transform={at(spot)} fill={fill(paint)} stroke="#fff" strokeWidth="2">
      <circle r="13" />
      <path d="M-9-27a9 9 0 1 1 .1 0ZM21-22a7 7 0 1 1 .1 0ZM31 7a9 9 0 1 1 .1 0ZM8 34a8 8 0 1 1 .1 0ZM-21 26a10 10 0 1 1 .1 0ZM-28-1a6 6 0 1 1 .1 0Z" />
    </g>
  );
}

function Tissue({ colour = sky, ...spot }: Spot & { colour?: string }) {
  return (
    <g transform={at(spot)}>
      <path
        d="M-32-16h18v32h-18ZM-9-16h18v32h-18ZM14-16h18v32h-18Z"
        fill="#1f4a68"
        stroke={colour}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <Dots d="M-23 4v1M0 4v1M23 4v1" colour="#8b6bc0" size={9} />
    </g>
  );
}

// Vessel walls run above and below the flow. A gap lets cells and fluid out.
function Vessel({
  gap = false,
  colour = coral,
}: {
  gap?: boolean;
  colour?: string;
}) {
  return (
    <path
      d={gap ? "M-37-19H37M-37 14H-12M14 14H37" : "M-37-17H37M-37 17H37"}
      stroke={colour}
      strokeWidth="8"
      strokeLinecap="round"
      strokeDasharray="8 12"
    />
  );
}

function Dna({ edited = false, ...spot }: Spot & { edited?: boolean }) {
  return (
    <g transform={at(spot)} fill="none" strokeWidth="4.5" strokeLinecap="round">
      <path
        d="M-28-5V5M-20-9V9M-4-6V6M4-6V6M20-9V9M28-5V5"
        stroke="#7f9fc4"
        strokeWidth="2.5"
      />
      <path d="M-34 0Q-24-20-12 0T12 0T34 0" stroke={mint} />
      <path d="M-34 0Q-24 20-12 0T12 0T34 0" stroke={lilac} />
      {edited && <path d="M-3-12L3 12" stroke={coral} strokeWidth="7" />}
    </g>
  );
}

function Pore({ blocked = false }: { blocked?: boolean }) {
  return (
    <>
      <Membrane y={14} colour={sky} />
      <path
        d="M-13-18V28M13-18V28"
        stroke={lilac}
        strokeWidth="9"
        strokeLinecap="round"
      />
      {blocked && (
        <path
          d="M-9-6H9"
          stroke={coral}
          strokeWidth="9"
          strokeLinecap="round"
        />
      )}
    </>
  );
}

// One cell above its two daughters.
function Division({ paint = "lagoon" }: { paint?: PaletteName }) {
  return (
    <>
      <path
        d="M-6-4L-15 8M6-4L15 8"
        stroke="#d8ecf7"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Cell y={-17} size={0.36} paint={paint} />
      <Cell x={-18} y={18} size={0.34} paint={paint} />
      <Cell x={18} y={18} size={0.34} paint={paint} />
    </>
  );
}

// A killer cell releases granules at its target.
function Attack({ antibody = false }: { antibody?: boolean }) {
  return (
    <>
      <Cell x={-19} size={0.45} paint={antibody ? "iris" : "violet"} />
      <Cell x={22} size={0.38} paint="rose" />
      {antibody ? (
        <Antibody x={2} y={-19} turn={90} size={0.5} />
      ) : (
        <Dots d="M1-6h.1M4 1h.1M0 8h.1" size={5} />
      )}
    </>
  );
}

function Crossed(spot: Spot) {
  return (
    <path
      transform={at(spot)}
      d="M-9-9L9 9M9-9L-9 9"
      stroke={coral}
      strokeWidth="5"
      strokeLinecap="round"
    />
  );
}

const scenes: Record<string, ReactNode> = {
  capture: (
    <Cell x={-6} y={5} size={0.72}>
      <Antigen x={27} y={-22} size={1.25} />
    </Cell>
  ),
  processing: (
    <>
      <circle r="31" fill="#1b4a5c" stroke={mint} strokeWidth="3" />
      <Dots d="M-14-13h.1M-5-16h.1M4-14h.1M-3 1h.1M6 3h.1M15 0h.1M-15 13h.1M-6 16h.1M3 15h.1" />
    </>
  ),
  recognition: <Contact chains={2} />,
  comparison: <Contact chains={2} colour={sky} cargo={coral} />,
  "cross-presentation": <Contact chains={1} colour={sky} />,
  "positive-selection": <Contact colour={sky} cargo="#d3e6f5" />,
  "direct-recognition": <Contact colour={gold} cargo={mint} />,
  "indirect-recognition": <Contact colour={sky} cargo={gold} />,
  priming: (
    <>
      <Cell x={-15} y={7} size={0.6} shape="branched" paint="green" />
      <Cell x={20} y={-13} size={0.4} paint="violet" />
    </>
  ),
  location: (
    <>
      <path
        d="M0-36Q-10 0 0 36"
        stroke="#d8ecf7"
        strokeWidth="2.5"
        strokeDasharray="4 5"
        fill="none"
      />
      <Cell x={-21} size={0.38} />
      <Cell x={20} size={0.38} paint="violet" />
    </>
  ),
  innate: (
    <>
      <Bacterium y={-15} size={0.9} />
      <path
        d="M-22 9V20M-22 9l-8-8M-22 9l8-8M0 9V20M0 9l-8-8M0 9l8-8M22 9V20M22 9l-8-8M22 9l8-8"
        stroke={mint}
        strokeWidth="4.5"
        strokeLinecap="round"
        fill="none"
      />
      <Membrane y={27} size={0.8} />
    </>
  ),
  "pattern-recognition": (
    <>
      <Bacterium y={-20} size={1.1} paint="rose" />
      <Dots d="M-15-6h.1M0-6h.1M15-6h.1" colour={gold} />
      <path
        d="M-15 20V9M-23 1Q-15 14-7 1M15 20V9M7 1Q15 14 23 1"
        stroke={sky}
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <Membrane y={28} size={0.85} />
    </>
  ),
  adaptive: (
    <>
      <Antibody x={-16} y={5} size={0.8} />
      <Antibody x={16} y={5} size={0.8} colour={lilac} tip={coral} />
      <Dots d="M-16-24h.1" />
      <Dots d="M16-24h.1" colour={coral} />
    </>
  ),
  humoral: (
    <>
      <Antibody x={-9} y={6} turn={-14} />
      <Antibody x={17} y={-10} turn={22} size={0.7} />
    </>
  ),
  "cell-mediated": <Attack />,
  adcc: <Attack antibody />,
  haematopoiesis: (
    <>
      <Cell x={-17} size={0.5} paint="iris" />
      <Cell x={18} y={-16} size={0.34} shape="neutrophil" paint="violet" />
      <ellipse
        cx="19"
        cy="17"
        rx="14"
        ry="10"
        fill="#c4556c"
        stroke={coral}
        strokeWidth="2.5"
      />
    </>
  ),
  recombination: (
    <>
      <Dna y={-13} size={0.95} />
      <path d="M-31 13h16v15h-16Z" fill={mint} />
      <path d="M-8 13H8V28H-8Z" fill={gold} />
      <path d="M15 13h16v15h-16Z" fill={lilac} />
    </>
  ),
  "clonal-selection": <Division />,
  "basophil-help": (
    <>
      <Division paint="iris" />
      <Dots d="M-6 29h.1M4 31h.1M0 21h.1" size={5} />
    </>
  ),
  "dark-zone": <Division paint="green" />,
  lymph: (
    <>
      <Vessel colour={mint} />
      <Antigen x={-10} size={0.85} />
      <Dots d="M12-3h.1M22 4h.1" colour={mint} size={6} />
    </>
  ),
  recirculation: (
    <>
      <Vessel gap />
      <Cell y={17} size={0.36} paint="violet" />
    </>
  ),
  mucus: (
    <>
      <path d="M-34-22Q-17-32 0-24T34-25V-9H-34Z" fill={mint} opacity=".55" />
      <path
        d="M-27 7q-3-8 2-14M-18 7q-3-8 2-14M-4 7q-3-8 2-14M5 7q-3-8 2-14M19 7q-3-8 2-14M28 7q-3-8 2-14"
        stroke={mint}
        strokeWidth="2.5"
        fill="none"
      />
      <Tissue y={22} size={0.95} />
    </>
  ),
  inflammation: (
    <>
      <Vessel gap />
      <ellipse cx="-18" cy="-3" rx="10" ry="7" fill="#d2556a" />
      <ellipse cx="17" cy="-4" rx="10" ry="7" fill="#d2556a" />
      <Dots d="M0 6h.1M-6 18h.1M5 23h.1M-1 32h.1" colour={sky} />
    </>
  ),
  "acute-phase": (
    <>
      <path
        d="M-34 7Q-35-21-10-19L27-13Q25-3 15-1L-22 20Q-33 24-34 7"
        fill="#b05762"
        stroke={coral}
        strokeWidth="2.5"
      />
      <Dots d="M4 13h.1M14 9h.1M12 21h.1M24 16h.1M22 28h.1" />
    </>
  ),
  extravasation: (
    <>
      <Vessel gap />
      <Cell x={-22} y={-3} size={0.27} shape="neutrophil" paint="iris" />
      <Cell x={1} y={19} size={0.33} shape="neutrophil" paint="iris" />
    </>
  ),
  phagocytosis: (
    <Cell shape="engulfing" paint="rose" size={0.8}>
      <circle
        cx="17"
        cy="-3"
        r="17"
        fill="#3c2342"
        stroke={mint}
        strokeWidth="2.5"
      />
      <Bacterium x={16} y={-3} size={0.48} turn={50} />
    </Cell>
  ),
  efferocytosis: (
    <Cell shape="engulfing" paint="iris" size={0.8}>
      <circle
        cx="17"
        cy="-3"
        r="18"
        fill="#2a2b52"
        stroke={mint}
        strokeWidth="2.5"
      />
      <Fragments x={17} y={-2} size={0.36} />
    </Cell>
  ),
  adcp: (
    <>
      <Cell x={-10} y={3} shape="engulfing" paint="rose" size={0.62} />
      <Antibody x={15} y={-9} turn={60} size={0.62} />
      <Bacterium x={26} y={-23} turn={-32} size={0.42} />
    </>
  ),
  classical: (
    <>
      <path
        d="M0-34V-22M0-22L-22-8M0-22L-8-7M0-22L8-7M0-22L22-8"
        stroke={lilac}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <Dots d="M-22-7h.1M-8-5h.1M8-5h.1M22-7h.1" colour={lilac} size={9} />
      <Antibody x={-13} y={14} turn={180} size={0.55} />
      <Antibody x={13} y={14} turn={180} size={0.55} />
      <Bacterium y={31} size={0.72} />
    </>
  ),
  lectin: (
    <>
      <path
        d="M0-32V-20L-19-4M0-20V-4M0-20L19-4"
        stroke={lilac}
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
      <Dots d="M-19-2h.1M0-2h.1M19-2h.1" colour={lilac} size={11} />
      <Dots d="M-19 10h.1M0 10h.1M19 10h.1" colour={mint} size={8} />
      <Bacterium y={25} size={1.1} />
    </>
  ),
  alternative: (
    <>
      <circle cx="-9" r="21" fill="#a678dc" stroke={lilac} strokeWidth="2.5" />
      <circle
        cx="13"
        cy="-10"
        r="14"
        fill="#e79641"
        stroke={gold}
        strokeWidth="2.5"
      />
      <circle
        cx="13"
        cy="13"
        r="10"
        fill="#2aa79e"
        stroke={mint}
        strokeWidth="2.5"
      />
      <path
        d="M31 25l-8-7"
        stroke={sky}
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  c3b: (
    <>
      <Bacterium y={12} size={1.25} />
      <Dots d="M-18-7h.1M0-7h.1M18-7h.1" size={15} />
      <Dots d="M-13-18h.1M5-18h.1M23-18h.1" colour={mint} size={9} />
    </>
  ),
  "factor-h": (
    <>
      <Membrane y={25} />
      <Dots d="M-4 7h.1" size={27} />
      <path
        d="M-27 16Q-33-6-14-13T13-12"
        stroke="#c5f8a5"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray="1 9"
        fill="none"
      />
      <Dots d="M19-20h.1" colour={lilac} size={15} />
    </>
  ),
  "antiviral-state": (
    <>
      <Cell size={0.78} paint="iris" />
      <Dna size={0.5} x={-6} y={3} />
      <Dots
        d="M-24-15h.1M-6-26h.1M16-22h.1M26-4h.1M20 17h.1M1 27h.1M-20 19h.1"
        colour="#c5f8a5"
        size={6}
      />
    </>
  ),
  "missing-self": (
    <>
      <Membrane y={-26} size={0.85} />
      <Receptor y={-5} colour={sky} />
      <path
        d="M-9 8H9V22H-9Z"
        fill="none"
        stroke={coral}
        strokeWidth="2.5"
        strokeDasharray="3 4"
      />
      <Membrane y={31} size={0.8} colour={coral} />
    </>
  ),
  costimulation: <Bridge shape="cup" left="#c5f8a5" />,
  cd40: <Bridge shape="plug" />,
  // The cup is the receptor. PD-1 sits on the T cell.
  "pd-l1": <Bridge shape="stop" left={lilac} right={coral} />,
  apoptosis: <Fragments paint="rose" size={0.9} />,
  "central-tolerance": (
    <>
      <Fragments size={0.7} x={-5} y={5} />
      <Groove x={19} y={-20} size={0.6} cargo="#d3e6f5" />
    </>
  ),
  "germinal-centre": (
    <>
      <ellipse rx="37" ry="34" fill="#174b58" stroke={mint} strokeWidth="2" />
      <Division />
    </>
  ),
  "light-zone": (
    <>
      <Cell x={-12} y={9} size={0.58} />
      <Antibody x={13} y={-9} turn={45} size={0.55} />
      <Antigen x={25} y={-23} size={0.85} />
    </>
  ),
  "b-competition": (
    <>
      <Cell x={-19} y={-18} size={0.35} />
      <Cell x={-19} y={18} size={0.35} />
      <Cell x={19} size={0.42} paint="violet" />
      <Dots d="M-1-10h.1M-1 10h.1" size={6} />
    </>
  ),
  hypermutation: <Dna edited size={1.05} />,
  affinity: (
    <>
      <Antibody x={3} y={9} size={1.1} />
      <Antigen x={-19} y={-18} size={0.95} />
      <circle
        cx="-18"
        cy="-14"
        r="17"
        fill="none"
        stroke="#c5f8a5"
        strokeWidth="2.5"
        strokeDasharray="4 4"
      />
    </>
  ),
  switching: (
    <>
      <Antibody x={-18} size={0.8} />
      <Antibody x={18} size={0.8} colour={lilac} />
      <path
        d="M-7 26H7M3 21l5 5-5 5"
        stroke="#e8f4fb"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </>
  ),
  "fab-fc": (
    <>
      <Antibody size={1.15} y={3} />
      <path
        d="M-33 7H-14M14 7H33"
        stroke="#e8f4fb"
        strokeWidth="2.5"
        strokeDasharray="4 4"
      />
    </>
  ),
  vaccination: (
    <>
      <Antigen x={-19} y={-3} size={1.05} />
      <Cell x={16} y={4} size={0.5} />
    </>
  ),
  booster: (
    <>
      <Antigen x={-15} y={-10} size={0.9} />
      <Antibody x={17} y={-15} size={0.5} />
      <Antibody x={22} y={15} size={0.5} />
      <Antibody x={-3} y={20} size={0.5} />
    </>
  ),
  "lineage-choice": (
    <>
      <path
        d="M0-31V-16L-15-3M0-16L15-3"
        stroke="#e8f4fb"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <Cell x={-19} y={13} size={0.4} paint="lagoon" />
      <Cell x={19} y={13} size={0.4} paint="honey" />
    </>
  ),
  "thymic-medulla": (
    <>
      <Tissue y={15} colour={lilac} />
      <Groove y={-17} size={0.8} colour={sky} />
    </>
  ),
  "receptor-editing": (
    <>
      <Antibody x={-18} size={0.8} />
      <Antibody x={18} size={0.8} tip="#c5f8a5" />
      <Crossed x={-18} y={-17} size={0.8} />
    </>
  ),
  "peripheral-tolerance": (
    <>
      <Receptor x={-13} y={-12} />
      <Groove x={-13} y={12} cargo="#d3e6f5" size={0.95} />
      <circle
        cx="21"
        r="12"
        fill="none"
        stroke={coral}
        strokeWidth="2.5"
        strokeDasharray="4 4"
      />
      <Crossed x={21} size={0.6} />
    </>
  ),
  autoimmunity: (
    <>
      <Cell x={-20} size={0.42} paint="violet" />
      <Fragments x={15} y={-12} size={0.5} paint="iris" />
      <Cell x={18} y={20} size={0.27} paint="iris" />
    </>
  ),
  "neutrophil-apoptosis": (
    <>
      <Cell x={-17} size={0.45} shape="neutrophil" paint="iris" />
      <Fragments x={20} size={0.5} paint="iris" />
    </>
  ),
  repair: (
    <>
      <Cell x={-10} y={-7} size={0.58} shape="engulfing" paint="iris" />
      <Dots d="M15-13h.1M22-3h.1M17 7h.1" colour="#c5f8a5" />
      <Tissue y={25} size={0.62} />
    </>
  ),
  "inflammation-resolution": (
    <>
      <Cell x={-18} size={0.4} shape="neutrophil" paint="iris" />
      <Dots d="M4-9h.1M10 0h.1M4 9h.1" colour={mint} />
      <path
        d="M20-23V23"
        stroke={coral}
        strokeWidth="6"
        strokeLinecap="round"
      />
    </>
  ),
  "immediate-allergy": (
    <>
      <Membrane y={24} colour={lilac} />
      <Antibody x={-15} y={4} size={0.75} colour={coral} />
      <Antibody x={15} y={4} size={0.75} colour={coral} />
      <Antigen y={-17} size={1.1} />
    </>
  ),
  "type-ii": (
    <>
      <Cell y={10} size={0.55} paint="rose" />
      <Antibody x={-20} y={-14} turn={145} size={0.55} />
      <Antibody y={-23} turn={180} size={0.55} />
      <Antibody x={20} y={-14} turn={-145} size={0.55} />
    </>
  ),
  "type-iii": (
    <>
      <Tissue y={24} size={0.8} />
      <Antigen x={-9} y={-12} size={0.85} />
      <Antigen x={14} y={-5} size={0.7} />
      <Antibody x={-19} y={-22} turn={150} size={0.5} />
      <Antibody x={12} y={-24} turn={190} size={0.5} />
    </>
  ),
  "type-iv": (
    <>
      <Cell x={-18} size={0.47} paint="violet" />
      <Fragments x={19} size={0.55} paint="rose" />
    </>
  ),
  "inborn-errors": (
    <>
      <Cell size={0.7} shape="neutrophil" paint="iris" />
      <Bacterium x={11} y={15} size={0.6} />
      <path
        d="M-28 27L28-27"
        stroke={coral}
        strokeWidth="4"
        strokeDasharray="6 6"
      />
    </>
  ),
  "antibody-deficiency": (
    <>
      <Cell x={-13} size={0.5} />
      <g opacity=".45">
        <Antibody x={21} y={-4} turn={20} size={0.75} />
      </g>
      <Crossed x={22} y={-2} size={0.7} />
    </>
  ),
  "complement-deficiency": (
    <>
      <g opacity=".5">
        <Pore />
      </g>
      <Crossed y={-3} size={1.1} />
    </>
  ),
  scid: (
    <>
      <circle
        cx="-19"
        r="17"
        fill="none"
        stroke={lilac}
        strokeWidth="3"
        strokeDasharray="5 5"
      />
      <Cell x={18} size={0.42} />
    </>
  ),
  "secondary-deficiency": (
    <>
      <Cell size={0.62} paint="violet" />
      <Virus x={-25} y={-14} size={0.8} />
      <Virus x={23} y={-22} size={0.7} />
      <Virus x={20} y={23} size={0.85} />
    </>
  ),
  allograft: (
    <>
      <Tissue y={13} colour={gold} />
      <Groove y={-18} size={0.8} colour={gold} cargo={coral} />
    </>
  ),
  "hyperacute-rejection": (
    <>
      <Vessel colour={gold} />
      <Antibody x={-20} y={1} size={0.45} />
      <Dots
        d="M6-6h.1M14-3h.1M8 3h.1M17 5h.1M22-4h.1M1 1h.1"
        colour={coral}
        size={9}
      />
    </>
  ),
  gvhd: (
    <>
      <Cell x={-17} size={0.5} paint="honey" />
      <Fragments x={20} size={0.52} paint="rose" />
    </>
  ),
  "immune-surveillance": (
    <>
      <Cell x={9} y={7} size={0.6} paint="rose" />
      <Cell x={-20} y={-14} size={0.34} paint="violet" />
      <Antigen x={14} y={-23} size={0.6} />
    </>
  ),
  "immune-evasion": (
    <>
      <Cell x={-13} size={0.55} paint="rose" />
      <Cell x={21} y={-15} size={0.27} paint="iris" />
      <Cell x={21} y={15} size={0.27} paint="iris" />
      <path
        d="M9-29V29"
        stroke="#e8f4fb"
        strokeWidth="2.5"
        strokeDasharray="4 5"
      />
    </>
  ),
};

export function hasScene(id: string) {
  return Object.hasOwn(scenes, id);
}

export function TopicScene({ id }: { id: string }) {
  return scenes[id];
}
