/* oxlint-disable jsx-a11y/prefer-tag-over-role -- Native HTML buttons and fieldsets cannot serve as SVG drawing groups. */
import type { Entry } from "@repo/knowledge-base";
import type { sites } from "@repo/knowledge-base/sites";
import { useId, useRef } from "react";

import { requiredItem } from "./catalog";
import { regionLinks } from "./explore";
import { discovery } from "./learning";
import type { Progress } from "./progress";
import { shortTitle, wrap } from "./topic-label";
import { NetworkGlyph } from "./TopicGlyph";
import { VisitMark } from "./VisitMark";

const sea = "#52e5cf";
const violet = "#bb9dff";
const gold = "#ffbc66";
const rose = "#ff8598";
const sky = "#82c5fc";

function repeat(count: number, render: (n: number) => React.ReactNode) {
  return Array.from({ length: count }, (_, i) => <g key={i}>{render(i)}</g>);
}

function Paint({ prefix: p }: { prefix: string }) {
  return (
    <defs>
      {(
        [
          ["teal", "#2b9d9a", "#103746", sea],
          ["berry", "#b34b75", "#401d40", rose],
          ["iris", "#7359a5", "#271e47", violet],
          ["red", "#ff8590", "#942641", "#ffb5a7"],
          ["honey", "#f6c67b", "#8e4a46", gold],
          ["blue", "#4a7eaf", "#142f54", sky],
          ["lumen", "#3e162e", "#822f42", "#bb586b"],
        ] as const
      ).map(([id, a, b, c]) => (
        <radialGradient id={p + id} key={id} cx=".38" cy=".29" r=".78">
          <stop stopColor={a} />
          <stop offset=".83" stopColor={b} />
          <stop offset="1" stopColor={c} stopOpacity=".6" />
        </radialGradient>
      ))}
      <radialGradient id={p + "glow"}>
        <stop stopColor={sea} stopOpacity=".18" />
        <stop offset="1" stopColor={sky} stopOpacity="0" />
      </radialGradient>
      <pattern
        id={p + "cells"}
        width="37"
        height="33"
        patternUnits="userSpaceOnUse"
      >
        <g
          fill="#e1dfef"
          fillOpacity=".095"
          stroke="#fff"
          strokeOpacity=".22"
          strokeWidth=".8"
        >
          <path d="M5 5Q17 0 17 10T6 17T5 5M21 19Q28 10 34 19T29 31T21 19" />
          <circle cx="26" cy="6" r="4" />
          <circle cx="9" cy="27" r="3" />
        </g>
        <circle cx="9" cy="11" r="4" fill="#14122a" opacity=".39" />
        <circle cx="28" cy="24" r="5" fill="#151329" opacity=".33" />
      </pattern>
      <pattern
        id={p + "dense"}
        width="24"
        height="24"
        patternUnits="userSpaceOnUse"
      >
        {repeat(2, (i) => (
          <g transform={`translate(${6 + i * 12} ${6 + i * 12})`}>
            <circle
              r="8"
              fill="#94f0f8"
              fillOpacity=".13"
              stroke={sea}
              strokeOpacity=".35"
            />
            <circle r="5" fill="#0b1737" opacity=".55" />
            <circle r="2" cx="-2" cy="-2" fill={sky} opacity=".35" />
          </g>
        ))}
      </pattern>
    </defs>
  );
}

type PaintFn = (name: string) => string;
type SceneProps = { fill: PaintFn };

function Tissue({
  d,
  fill,
  tone = "iris",
  colour = violet,
  dense = false,
}: {
  d: string;
  fill: PaintFn;
  tone?: string;
  colour?: string;
  dense?: boolean;
}) {
  return (
    <>
      <path
        d={d}
        fill={fill(tone)}
        stroke="#0a1121"
        strokeWidth="9"
        strokeLinejoin="round"
      />
      <path
        d={d}
        fill={fill(dense ? "dense" : "cells")}
        stroke={colour}
        strokeOpacity=".75"
        strokeWidth="2.4"
      />
    </>
  );
}

function Cell({
  x,
  y,
  r = 17,
  colour = sea,
  shape = "round",
  still = false,
}: {
  x: number;
  y: number;
  r?: number;
  colour?: string;
  shape?: "round" | "granular" | "branch" | "lobed" | "engulf";
  still?: boolean;
}) {
  return (
    <g
      data-cell-shape={shape}
      transform={`translate(${x} ${y}) scale(${r / 20})`}
      fill={colour}
      stroke={colour}
    >
      {shape === "branch" && (
        <g strokeWidth="3" fill="none" strokeLinecap="round">
          {repeat(8, (i) => (
            <path
              transform={`rotate(${i * 45})`}
              d={
                i % 2
                  ? "M10 0Q24 -7 33 4L46 0M33 4L38 15"
                  : "M12 0L27 6L38 -4M27 6L34 16"
              }
            />
          ))}
        </g>
      )}
      <g className={still ? undefined : "site-breathe"}>
        {shape === "engulf" ? (
          <path
            d="M-19 -3Q-27 -26 -7 -19T20 -13Q7 -9 14 2T24 7C21 29 -15 25 -19 -3Z"
            fillOpacity=".55"
            strokeWidth="2"
          />
        ) : (
          <circle r="20" fillOpacity=".55" strokeWidth="2" />
        )}
        {shape === "lobed" ? (
          <path
            className={still ? undefined : "cell-core"}
            fill="#392754"
            d="M-15 -4Q-14 -15 -6 -12L7 -10Q17 -8 12 0L6 10Q1 19 -6 11L-3 3Q9 -3 2 -6T-5 0Q-16 7 -15 -4Z"
          />
        ) : (
          <ellipse
            className={still ? undefined : "cell-core"}
            cx="-3"
            cy="1"
            rx="11"
            ry="13"
            fill="#1d2142"
            strokeOpacity=".6"
            strokeWidth="2"
          />
        )}
        {shape === "granular" &&
          repeat(18, (i) => (
            <circle
              cx={Math.round(Math.cos(i * 2.4) * (4 + i * 0.7))}
              cy={Math.round(Math.sin(i * 2.4) * (4 + i * 0.7))}
              r="2"
              stroke="none"
            />
          ))}
        <path
          d="M-14 -8Q-9 -16 -2 -15"
          fill="none"
          stroke="white"
          opacity=".58"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="-6" cy="-4" r="3" stroke="none" opacity=".4" />
      </g>
    </g>
  );
}

function RedCell({
  x,
  y,
  fill,
  angle = 0,
  still = false,
}: {
  x: number;
  y: number;
  fill: PaintFn;
  angle?: number;
  still?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={still ? undefined : "site-disc"}
        transform={`rotate(${angle})`}
      >
        <ellipse
          rx="20"
          ry="14"
          fill={fill("red")}
          stroke="#ff9d98"
          strokeWidth="1.5"
        />
        <ellipse
          rx="10"
          ry="6"
          fill="#832e4c"
          stroke="#ffb5ad"
          strokeOpacity=".37"
        />
        <path
          d="M-16 -5Q-11 -12 0 -11"
          fill="none"
          stroke="#ffd4cc"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function Antibody({
  x,
  y,
  angle = 0,
}: {
  x: number;
  y: number;
  angle?: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle})`}
      fill="none"
      strokeLinecap="round"
      strokeWidth="5"
    >
      <path d="M0 13V0L-10 -12M0 0L10 -12" stroke={sea} />
      <path d="M-10 -12L-14 -17M10 -12L14 -17" stroke={gold} />
    </g>
  );
}

function Tube({
  d,
  lymph = false,
  width = 34,
}: {
  d: string;
  lymph?: boolean;
  width?: number;
}) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke="#0c1527" strokeWidth={width + 10} />
      <path
        d={d}
        stroke={lymph ? sea : rose}
        strokeOpacity=".8"
        strokeWidth={width + 5}
      />
      <path d={d} stroke={lymph ? "#1b666b" : "#732c48"} strokeWidth={width} />
      <path
        d={d}
        className="site-stream"
        stroke={lymph ? "#a8ffdf" : "#ffabad"}
        strokeDasharray="1 27 3 35"
        strokeWidth={width * 0.25}
      />
    </g>
  );
}

function Node({ fill }: SceneProps) {
  return (
    <>
      <Tube d="M552 89L532 157" lymph width={15} />
      <Tube d="M287 412L346 367" lymph width={15} />
      <Tube d="M520 273Q560 264 612 298" lymph width={15} />
      <Tissue
        fill={fill}
        d="M260 230C254 123 413 74 518 118C617 159 602 229 551 245C494 265 578 322 542 379C463 486 238 414 260 230Z"
      />
      <path
        d="M487 263C392 205 313 281 368 344S480 348 513 306"
        fill="none"
        stroke={violet}
        strokeOpacity=".3"
        strokeWidth="16"
      />
      {repeat(6, (i) => (
        <ellipse
          cx={[310, 373, 475, 545, 327, 435][i]}
          cy={[236, 167, 175, 211, 362, 396][i]}
          rx={i === 2 ? 55 : 33}
          ry={i === 2 ? 52 : 30}
          fill={fill("teal")}
          stroke={sea}
          strokeOpacity=".75"
        />
      ))}
      <Cell x={493} y={174} r={13} />
      <Cell x={460} y={225} r={15} />
      <Cell x={477} y={250} r={14} colour={violet} />
      <Cell x={372} y={294} r={15} colour={gold} shape="branch" />
      <Cell x={345} y={312} colour={violet} r={13} />
      <Cell x={416} y={341} colour={violet} r={12} />
    </>
  );
}

function Follicle({ fill }: SceneProps) {
  return (
    <>
      <circle
        cx="420"
        cy="269"
        r="180"
        fill={fill("teal")}
        stroke={sea}
        strokeWidth="3"
      />
      <circle
        cx="420"
        cy="269"
        r="166"
        fill="none"
        stroke="#183451"
        strokeWidth="15"
        strokeDasharray="3 7"
      />
      <Tissue
        fill={fill}
        tone="blue"
        colour={sky}
        d="M273 248Q282 118 416 118T569 249C588 460 276 481 273 248Z"
      />
      <Tissue
        fill={fill}
        tone="iris"
        dense
        d="M276 250Q335 300 440 305T564 283C533 475 279 449 276 250Z"
      />
      {repeat(3, (i) => (
        <Cell
          shape="branch"
          x={355 + i * 74}
          y={191 + i * 26}
          r={24}
          colour={gold}
        />
      ))}
      {repeat(6, (i) => (
        <Cell
          x={[347, 485, 315, 441, 392, 515][i]!}
          y={[158, 167, 237, 251, 229, 292][i]!}
          r={13}
        />
      ))}
      <Cell x={417} y={252} colour={violet} r={14} />
    </>
  );
}

function Marrow({ fill }: SceneProps) {
  return (
    <>
      <Tissue
        fill={fill}
        tone="berry"
        colour={rose}
        d="M257 136L340 97L436 132L526 98L584 154L578 389L510 429L392 408L280 431L254 375Z"
      />
      <Tube d="M414 117C370 237 491 251 421 426" width={32} />
      <Tube d="M431 230Q494 210 556 272" width={14} />
      {repeat(35, (i) => (
        <Cell
          x={267 + ((i * 83) % 297)}
          y={138 + ((i * 93) % 256)}
          r={7 + (i % 5)}
          colour={i % 3 === 0 ? sky : violet}
          still
        />
      ))}
      <g
        stroke={gold}
        strokeWidth="19"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M256 126L258 408L342 419L378 367M256 206L324 241L348 320M324 241L346 205M261 369L302 308M575 120L579 390L532 419L465 404M579 250L497 275L470 326M509 278L535 330" />
      </g>
      <path
        d="M250 129L253 398M570 127V374M257 207L322 243L341 312"
        fill="none"
        stroke="#fff3cd"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <Cell x={336} y={343} r={18} />
      <Cell x={512} y={363} r={18} />
      <Cell x={513} y={177} r={19} colour={violet} />
      <RedCell x={404} y={165} fill={fill} angle={72} />
      <RedCell x={448} y={298} fill={fill} angle={-83} />
    </>
  );
}

function Thymus({ fill }: SceneProps) {
  return (
    <>
      <Tissue
        fill={fill}
        tone="iris"
        dense
        d="M271 186C282 96 365 78 431 113C485 70 575 144 561 200C643 264 556 326 576 357C563 440 461 456 413 418C293 463 226 380 265 297C233 276 236 209 271 186Z"
      />
      <Tissue
        fill={fill}
        tone="blue"
        colour={sky}
        d="M313 254C305 186 373 180 413 203C458 147 522 215 493 249C562 303 490 388 412 351C344 380 307 335 313 254Z"
      />
      {repeat(4, (i) => (
        <Cell
          x={325 + ((i * 71) % 195)}
          y={217 + ((i * 47) % 120)}
          shape="branch"
          r={13}
          colour={sky}
        />
      ))}
      <Cell x={517} y={174} colour={violet} />
      <Cell x={505} y={361} colour={violet} />
      <Cell x={389} y={289} colour={gold} />
    </>
  );
}

function Spleen({ fill }: SceneProps) {
  return (
    <>
      <Tissue
        fill={fill}
        tone="berry"
        colour={rose}
        d="M242 259C234 131 419 62 517 116C614 173 553 224 569 296C581 411 413 487 309 393C276 362 242 294 242 259Z"
      />
      {repeat(12, (i) => (
        <g
          transform={`translate(${290 + ((i * 57) % 211)} ${150 + ((i * 109) % 217)}) scale(.54)`}
        >
          <RedCell x={0} y={0} fill={fill} angle={i * 42} still={i % 3 !== 0} />
        </g>
      ))}
      <Tube d="M610 287Q500 278 438 239T319 200" width={17} />
      <Tube d="M399 220L478 180L479 133" width={8} />
      <Tube d="M496 264L461 323L492 381" width={11} />
      {repeat(4, (i) => (
        <g
          transform={`translate(${[348, 479, 458, 362][i]} ${[209, 180, 326, 275][i]})`}
        >
          <ellipse
            rx="44"
            ry="36"
            fill={fill("teal")}
            stroke={sea}
            strokeWidth="2"
          />
          <ellipse rx="27" ry="24" fill={fill("iris")} stroke={violet} />
          <circle r="9" fill="#932540" stroke={rose} strokeWidth="3" />
        </g>
      ))}
      <Cell x={363} y={348} shape="engulf" r={22} colour={gold} />
      <RedCell x={382} y={346} fill={fill} angle={33} />
    </>
  );
}

function Lymph({ fill }: SceneProps) {
  return (
    <>
      <path
        d="M240 110L544 373M240 412L490 191M336 89L483 377"
        fill="none"
        stroke={sea}
        strokeWidth="21"
        strokeOpacity=".12"
      />
      <Tube
        d="M240 159C388 152 307 303 409 334Q476 351 505 356"
        lymph
        width={55}
      />
      <Tube
        d="M589 135C500 135 464 179 473 248Q481 330 527 349"
        lymph
        width={55}
      />
      <path
        d="M295 139Q312 156 319 178M279 189Q295 185 313 184M520 178Q506 178 488 181M489 136Q481 155 481 176"
        fill="none"
        stroke="#acecda"
        strokeWidth="5"
      />
      <Cell x={476} y={218} r={14} shape="branch" colour={gold} />
      <Cell x={384} y={322} r={12} colour={violet} />
      <Cell x={285} y={171} r={9} colour={sea} />
      <Tissue
        fill={fill}
        tone="iris"
        d="M479 345C494 276 596 297 596 365C587 439 499 435 479 396Q461 367 479 345Z"
      />
      {repeat(4, (i) => (
        <circle
          cx={502 + i * 23}
          cy={342 - (i % 3) * 7}
          r="12"
          fill={fill("teal")}
          stroke={sea}
        />
      ))}
    </>
  );
}

function Vessel({
  fill,
  kind,
}: SceneProps & { kind: "blood" | "plasma" | "graft" }) {
  return (
    <>
      {kind === "graft" && (
        <Tissue fill={fill} tone="iris" d="M253 104H588V435H253Z" />
      )}
      <rect
        x="228"
        y={kind === "graft" ? 189 : 125}
        width="384"
        height={kind === "graft" ? 176 : 287}
        rx="45"
        fill={fill("lumen")}
      />
      {repeat(2, (i) => (
        <g
          transform={`translate(230 ${i ? (kind === "graft" ? 360 : 410) : kind === "graft" ? 197 : 133})`}
        >
          {repeat(8, (j) => (
            <g transform={`translate(${j * 47} 0)`}>
              <rect
                width="47"
                height="23"
                y="-11"
                fill={fill("berry")}
                stroke={rose}
                rx="11"
              />
              <ellipse rx="10" ry="5" cx="25" fill="#372349" />
            </g>
          ))}
        </g>
      ))}
      {repeat(3, (i) => (
        <path
          d={`M254 ${225 + i * 44}h327`}
          fill="none"
          stroke="#fd9f9e"
          strokeOpacity=".52"
          className="site-stream"
          strokeDasharray="1 23 5 37"
          strokeWidth="4"
          strokeLinecap="round"
        />
      ))}
      {kind === "blood" ? (
        <>
          {repeat(17, (i) => (
            <RedCell
              x={267 + ((i * 113) % 286)}
              y={173 + ((i * 61) % 210)}
              angle={i * 47}
              fill={fill}
              still={i % 3 !== 0}
            />
          ))}
          <Cell x={324} y={192} r={29} colour={gold} shape="engulf" />
          <Cell x={504} y={191} r={23} colour={violet} />
          <Cell x={312} y={334} r={22} colour={violet} shape="granular" />
          <Cell x={495} y={340} r={22} colour={sky} shape="branch" />
        </>
      ) : kind === "plasma" ? (
        <>
          <Cell x={506} y={342} r={52} colour={violet} />
          {repeat(8, (i) => (
            <g transform={`translate(506 342) rotate(${i * 45})`}>
              <path d="M0 -50v-14" stroke={sea} strokeWidth="4" />
              <circle cy="-64" r="6" fill={sky} stroke={sea} />
            </g>
          ))}
          {repeat(14, (i) => (
            <circle
              className="site-particle"
              cx={268 + ((i * 79) % 288)}
              cy={175 + ((i * 47) % 85)}
              r={5 + (i % 3)}
              fill={fill("honey")}
              stroke={gold}
            />
          ))}
          <g transform="translate(331 332) rotate(25)">
            <rect
              x="-63"
              y="-35"
              width="126"
              height="70"
              rx="35"
              stroke={gold}
              strokeWidth="5"
              fill={fill("honey")}
            />
            {repeat(7, (i) => (
              <circle cx={i * 13 - 38} cy="-38" r="6" fill={sea} stroke={sky} />
            ))}
          </g>
          <Antibody x={505} y={195} angle={22} />
          <Antibody x={391} y={197} angle={-51} />
        </>
      ) : (
        <>
          {repeat(6, (i) => (
            <RedCell
              x={270 + i * 49}
              y={258 + ((i * 83) % 58)}
              angle={i * 33}
              fill={fill}
            />
          ))}
          {repeat(4, (i) => (
            <Antibody x={279 + i * 55} y={332} angle={180} />
          ))}
          {repeat(20, (i) => (
            <circle
              cx={439 + ((i * 47) % 104)}
              cy={237 + ((i * 55) % 92)}
              r={10 + (i % 6)}
              fill={fill("red")}
              stroke={rose}
            />
          ))}
          {repeat(9, (i) => (
            <path
              d={`M${429 + i * 15} 214l${93 - i * 22} 122`}
              stroke="#ffe0a2"
              strokeOpacity=".69"
              strokeWidth="1.5"
            />
          ))}
        </>
      )}
    </>
  );
}

function Lining({
  fill,
  kind,
}: SceneProps & { kind: "skin" | "gut" | "airway" }) {
  const skin = kind === "skin";
  const height = skin ? 119 : kind === "gut" ? 74 : 106;
  const start = skin ? 139 : kind === "gut" ? 210 : 223;
  return (
    <>
      <Tissue
        fill={fill}
        tone={skin ? "berry" : "iris"}
        d={`M237 ${start + height - 16}h366v${438 - start - height}q-84 26 -171 -1T237 424Z`}
      />
      {repeat(12, (i) => (
        <g transform={`translate(${237 + 30.5 * i} ${start})`}>
          <rect
            width="31"
            height={height}
            rx="9"
            stroke={skin ? rose : sea}
            fill={fill(skin ? "berry" : "teal")}
          />
          <ellipse
            cx="16"
            cy={kind === "gut" && i === 9 ? 60 : height * 0.64}
            rx="9"
            ry="13"
            fill="#182249"
            stroke={skin ? rose : sea}
            opacity=".82"
          />
          {!skin && (
            <path
              d={Array.from(
                { length: 5 },
                (_, j) =>
                  `M${3 + j * 6} 0q1 -10 8 ${kind === "airway" ? -32 : -12}`,
              ).join("")}
              fill="none"
              strokeWidth="2"
              stroke={sea}
              className={kind === "airway" ? "site-cilium" : undefined}
              data-wave={kind === "airway" ? i % 6 : undefined}
            />
          )}
        </g>
      ))}
      {skin ? (
        <>
          {repeat(3, (i) => (
            <g transform={`translate(239 ${108 + i * 17})`}>
              {repeat(8, (j) => (
                <rect
                  x={j * 45}
                  width="45"
                  height="18"
                  rx="7"
                  stroke="#f6c190"
                  fill={fill("honey")}
                />
              ))}
            </g>
          ))}
          <Cell x={497} y={184} shape="branch" colour={gold} r={23} />
          <Cell x={329} y={319} shape="granular" colour={violet} r={27} />
          <Cell x={500} y={343} shape="granular" colour={violet} />
          <Cell x={544} y={345} colour={sea} />
          <Tube d="M245 389C374 406 422 332 470 388T588 392" width={13} />
        </>
      ) : kind === "gut" ? (
        <>
          <ellipse
            cx="333"
            cy="339"
            rx="83"
            ry="51"
            fill={fill("teal")}
            stroke={sea}
            strokeWidth="2"
          />
          <ellipse cx="333" cy="339" rx="83" ry="51" fill={fill("dense")} />
          <path
            d="M282 204Q295 214 317 204L317 287Q297 232 282 287Z"
            fill={fill("honey")}
            stroke={gold}
            strokeWidth="2"
          />
          <circle cx="296" cy="225" r="6" fill="#fbe8c7" />
          <Cell x={514} y={354} colour={sky} r={27} />
          <g transform="translate(527 235) scale(.56)">
            <Antibody x={0} y={-13} />
            <Antibody x={0} y={13} angle={180} />
          </g>
          <Antibody x={563} y={129} />
          <Antibody x={563} y={155} angle={180} />
          {repeat(9, (i) => (
            <rect
              className="site-particle"
              x={261 + ((i * 113) % 242)}
              y={101 + ((i * 83) % 69)}
              width="29"
              height="13"
              stroke={gold}
              fill={fill("honey")}
              rx="7"
            />
          ))}
        </>
      ) : (
        <>
          <path
            d="M237 147Q303 168 420 146T603 141V193Q512 179 389 200T237 193Z"
            stroke={sky}
            fill={fill("blue")}
            strokeWidth="2"
            opacity=".8"
          />
          <path
            d="M254 173C396 195 478 134 587 168"
            className="site-stream"
            stroke={gold}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray="1 24 5 36"
            fill="none"
          />
          <Cell x={503} y={369} r={22} colour={sea} />
          <Cell x={562} y={337} r={18} colour={violet} />
          {repeat(7, (i) => (
            <circle
              className="site-particle"
              cx={430 + i * 10}
              cy={327 + ((i * 19) % 26)}
              r={3 + (i % 3)}
              fill={gold}
            />
          ))}
        </>
      )}
    </>
  );
}

function Crypt({ fill }: SceneProps) {
  return (
    <>
      <Tissue fill={fill} d="M242 191H596V423H242Z" />
      <path
        d="M244 182H361V343C359 409 476 404 476 336V182H594"
        fill="#0b1928"
        stroke={sea}
        strokeOpacity=".5"
        strokeWidth="2"
      />
      {repeat(2, (i) => (
        <g transform={i ? "translate(838 0) scale(-1 1)" : undefined}>
          {repeat(4, (j) => (
            <rect
              x={236 + j * 28}
              y="160"
              width="28"
              height="62"
              rx="9"
              fill={fill("teal")}
              stroke={sea}
            />
          ))}
          {repeat(6, (j) => (
            <rect
              x="312"
              y={224 + j * 26}
              width="50"
              height="26"
              rx="10"
              fill={fill("teal")}
              stroke={sea}
            />
          ))}
        </g>
      ))}
      {repeat(5, (i) => (
        <Cell
          x={357 + i * 31}
          y={Math.round(351 + Math.sin(i * 0.8) * 34)}
          colour={i % 2 ? gold : sea}
          r={19}
          shape={i % 2 ? "granular" : "round"}
        />
      ))}
      {repeat(7, (i) => (
        <circle
          className="site-particle"
          cx={387 + ((i * 41) % 62)}
          cy={296 + i * 5}
          r={4 + (i % 3)}
          fill={gold}
        />
      ))}
      {repeat(10, (i) => (
        <rect
          className="site-particle"
          x={263 + ((i * 63) % 302)}
          y={99 + ((i * 39) % 47)}
          width="21"
          height="10"
          rx="5"
          fill={fill("honey")}
          stroke={gold}
        />
      ))}
      <Cell x={280} y={319} colour={sky} />
    </>
  );
}

function Inflamed({ fill }: SceneProps) {
  return (
    <>
      <Tissue fill={fill} d="M226 206H614V389Q529 444 414 417T226 430Z" />
      <rect
        x="226"
        y="106"
        width="388"
        height="111"
        rx="27"
        fill={fill("lumen")}
      />
      {repeat(6, (i) => (
        <RedCell
          x={265 + i * 57}
          y={144 + ((i * 29) % 44)}
          angle={-32 + i * 24}
          fill={fill}
        />
      ))}
      {repeat(6, (i) => (
        <rect
          x={228 + i * 61 + (i > 3 ? 24 : 0)}
          y="203"
          width="60"
          height="28"
          rx="14"
          stroke={rose}
          fill={fill("berry")}
        />
      ))}
      <Cell x={484} y={222} r={20} colour={sky} shape="lobed" />
      <Cell x={504} y={324} r={23} colour={sky} shape="lobed" />
      <Cell x={327} y={353} r={39} colour={gold} shape="engulf" />
      <Cell x={369} y={351} r={14} colour={sky} shape="lobed" />
      {repeat(15, (i) => (
        <circle
          className="site-particle"
          cx={322 + ((i * 93) % 162)}
          cy={269 + ((i * 37) % 78)}
          fill={sea}
          r={2 + (i % 4)}
        />
      ))}
    </>
  );
}

function Liver({ fill }: SceneProps) {
  return (
    <>
      <Tissue
        fill={fill}
        tone="berry"
        colour={rose}
        d="M227 283C229 143 270 119 380 126C479 131 527 180 604 162C625 157 621 201 592 235Q548 284 470 283Q413 264 352 315C283 370 227 351 227 283Z"
      />
      <path
        d="M443 138Q421 224 450 276"
        stroke="#ffc2a3"
        strokeWidth="3"
        fill="none"
      />
      <path
        d="M431 137Q419 226 442 274"
        stroke="#732438"
        strokeWidth="12"
        fill="none"
      />
      <Cell x={502} y={215} r={15} colour={sea} />
      <Tube d="M268 373Q405 372 409 280" width={15} />
      <Tube d="M475 282Q476 393 584 370" width={15} />
      {repeat(6, (i) => (
        <circle
          className="site-particle"
          cx={292 + 16 * i}
          cy={353 - i * 6}
          r={4 + (i % 2)}
          fill={gold}
        />
      ))}
      {repeat(6, (i) => (
        <circle
          className="site-particle"
          cx={485 + 15 * i}
          cy={318 + 7 * i}
          r="5"
          fill={sea}
        />
      ))}
    </>
  );
}

function Cluster({ fill, tumour }: { fill: PaintFn; tumour: boolean }) {
  return (
    <>
      <Tissue
        fill={fill}
        tone="iris"
        d="M255 161C322 91 516 77 576 194S537 462 399 437S194 275 255 161Z"
      />
      {repeat(29, (i) => (
        <g
          transform={`translate(${Math.round(416 + Math.cos(i * 2.39) * Math.sqrt(i) * 26)} ${Math.round(277 + Math.sin(i * 2.39) * Math.sqrt(i) * 24)})`}
        >
          <circle
            r={tumour ? 21 + (i % 14) : 24}
            fill={fill(tumour ? "berry" : "teal")}
            stroke={tumour ? rose : sea}
          />
          <ellipse
            className="cell-core"
            rx={tumour ? 13 : 10}
            ry={tumour ? 16 : 9}
            fill="#28193b"
            opacity=".72"
          />
          <circle cx="-4" cy="-2" r="4" fill={violet} opacity=".58" />
        </g>
      ))}
      {tumour ? (
        <>
          <Cell x={495} y={171} colour={violet} r={21} />
          <Cell x={550} y={301} colour={violet} r={24} />
          <path
            d="M511 307h8M524 307h8"
            stroke={gold}
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <Cell x={518} y={209} colour={violet} r={21} />
          <Cell x={314} y={356} colour={gold} shape="engulf" r={28} />
          <Cell x={516} y={335} colour={sea} r={16} />
        </>
      )}
    </>
  );
}

function Illustration({ id, fill }: { id: string; fill: PaintFn }) {
  switch (id) {
    case "node":
      return <Node fill={fill} />;
    case "follicle":
      return <Follicle fill={fill} />;
    case "marrow":
      return <Marrow fill={fill} />;
    case "thymus":
      return <Thymus fill={fill} />;
    case "spleen":
      return <Spleen fill={fill} />;
    case "lymph":
      return <Lymph fill={fill} />;
    case "blood":
    case "plasma":
    case "graft":
      return <Vessel fill={fill} kind={id} />;
    case "skin":
    case "airway":
    case "gut":
      return <Lining fill={fill} kind={id} />;
    case "crypt":
      return <Crypt fill={fill} />;
    case "tissue":
      return <Inflamed fill={fill} />;
    case "liver":
      return <Liver fill={fill} />;
    case "islet":
    case "tumour":
      return <Cluster fill={fill} tumour={id === "tumour"} />;
    default:
      throw new Error("Missing anatomical illustration");
  }
}

type Props = {
  focus: string;
  site: (typeof sites)[number];
  catalog: Record<string, Entry>;
  inspect: (id: string) => void;
  progress: Progress | null;
};

// Keep each column in anatomical order. Allocate height by topic count so
// the two longest lists (blood and lymph node) still fit without scrolling.
function regions(
  site: Props["site"],
  left: boolean,
  catalog: Props["catalog"],
) {
  const points = site.points
    .filter(([, x]) => x < 420 === left)
    .sort((a, b) => a[2] - b[2]);
  const gap = 14;
  const rows = points.reduce((n, [, , , ids]) => n + ids.length, 0);
  const needsHeading = ([label, , , ids]: Props["site"]["points"][number]) =>
    ids.length > 1 && requiredItem(catalog, ids[0]!).title !== label;
  const headers = points.filter(needsHeading).length;
  const fixed = headers * 27 + (points.length - 1) * gap;
  const height = Math.min(64, (480 - fixed) / rows);
  let top = 260 - (fixed + rows * height) / 2;
  return points.map((point) => {
    const [label, x, y, ids] = point;
    const header = needsHeading(point) ? 27 : 0;
    const total = header + height * ids.length;
    const region = { label, x, y, ids, header, top, total, height, left };
    top += total + gap;
    return region;
  });
}

function Region({
  region,
  focus,
  catalog,
  inspect,
  progress,
}: Omit<Props, "site"> & { region: ReturnType<typeof regions>[number] }) {
  const { label, x, y, ids, header, top, total, height, left } = region;
  const selected = ids.includes(focus);
  const group = ids.length > 1;
  const choice = useRef<SVGGElement>(null);
  const links = regionLinks(label, ids, catalog);
  const prefix = useId();
  const colour = selected ? sea : "#b9cddd";
  const bx = left ? 14 : 626;
  const by = top + total / 2;
  const path = `M${left ? bx + 200 : bx} ${by}H${left ? 225 : 615}L${x} ${y}`;
  return (
    <g role="group" aria-label={label} className="site-region">
      <g pointerEvents="none" aria-hidden="true">
        <path
          d={path}
          stroke="#061021"
          opacity=".8"
          strokeWidth="5"
          fill="none"
        />
        <path
          d={path}
          stroke={colour}
          strokeOpacity={selected ? 1 : 0.8}
          strokeWidth={selected ? 2.75 : 1.75}
          fill="none"
        />
        <circle
          className="site-pin"
          cx={x}
          cy={y}
          r={selected ? 6 : 5}
          fill={colour}
          stroke="#0a1121"
          strokeWidth={2}
        />
        {group && (
          <>
            <rect
              x={bx}
              y={top}
              width="200"
              height={total}
              rx="13"
              fill="#101d30"
              stroke={colour}
              strokeOpacity={selected ? 0.9 : 0.5}
            />
            {header > 0 && (
              <text
                x={bx + 100}
                y={top + 19}
                textAnchor="middle"
                fill={colour}
                fontSize={Math.min(16, 184 / (label.length * 0.6))}
                fontWeight="650"
              >
                {label}
              </text>
            )}
          </>
        )}
      </g>
      {header > 0 && (
        // There is no single destination for a location such as White pulp.
        // Tapping its dot brings the current or first choice into focus.
        <circle
          cx={x}
          cy={y}
          r={25}
          fill="transparent"
          className="cursor-pointer"
          role="button"
          aria-label={"Find topics in " + label}
          tabIndex={0}
          onClick={() => choice.current?.focus()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              choice.current?.focus();
            }
          }}
        />
      )}
      {ids.map((id, i) => {
        const entry = requiredItem(catalog, id);
        const title = shortTitle(id, entry.title);
        const name = group ? title : label;
        const link = links.find((edge) => edge.to === id);
        const active = focus === id;
        const open = () => inspect(id);
        const cy = top + header + (i + 0.5) * height;
        const lines = height >= (link ? 52 : 42) ? wrap(name, 17) : [name];
        const size = Math.min(
          link ? 15 : height >= 50 ? 18 : height >= 38 ? 16 : 14,
          158 / (Math.max(...lines.map((line) => line.length)) * 0.57),
        );
        const icon = Math.min(30, height - 5);
        const status = discovery(id, progress);
        return (
          <g
            key={id}
            ref={(selected ? active : i === 0) ? choice : undefined}
            role="button"
            className="site-key"
            data-inspect={id}
            aria-current={active || undefined}
            aria-label={
              name === entry.title ? name : name + " · " + entry.title
            }
            aria-describedby={status || link ? prefix + id : undefined}
            tabIndex={0}
            onClick={open}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                open();
              }
            }}
          >
            {(status || link) && (
              <desc id={prefix + id}>
                {[link && label + " " + link.label + " " + entry.title, status]
                  .filter(Boolean)
                  .join(" · ")}
              </desc>
            )}
            {!header && i === 0 && (
              <circle cx={x} cy={y} r={25} fill="transparent" />
            )}
            <rect
              x={bx + (group ? 3 : 0)}
              y={cy - height / 2 + 1}
              width={group ? 194 : 200}
              height={height - 2}
              rx={group ? 9 : 13}
              fill={active ? "#133b42" : "#101d30"}
              stroke={active ? sea : "#b9cddd"}
              strokeOpacity={active ? 1 : group ? 0.12 : 0.5}
              strokeWidth={active ? 2 : 1.5}
            />
            <g
              data-glyph={id}
              transform={`translate(${bx + 22} ${cy}) scale(${icon / 108})`}
              aria-hidden="true"
            >
              <NetworkGlyph id={id} kind={entry.kind} small />
            </g>
            <VisitMark
              status={status}
              x={bx + 22 - icon * 0.33}
              y={cy - icon * 0.33}
              size={icon * 0.49}
            />
            {link && (
              <text
                aria-hidden="true"
                x={bx + 42}
                y={cy - (lines.length === 1 ? 4 : 12)}
                fill={sea}
                fontWeight="550"
                fontSize={Math.min(13, 146 / (link.label.length * 0.6))}
              >
                {link.label}
              </text>
            )}
            <text
              x={bx + 42}
              fontSize={size}
              fontWeight="600"
              fill={active ? "#93fff1" : "#eff6ff"}
            >
              {lines.map((line, n) => (
                <tspan
                  key={n}
                  x={bx + 42}
                  y={
                    cy +
                    (link ? 8 : 0) +
                    size * 0.35 +
                    (n - (lines.length - 1) / 2) * (size + 1)
                  }
                >
                  {n ? " " : ""}
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function Sites({ focus, site, catalog, inspect, progress }: Props) {
  const prefix = useId();
  const fill = (id: string) => "url(#" + prefix + id + ")";
  const index = site.points.findIndex(([, , , ids]) => ids.includes(focus));
  const active = site.points[index];
  if (!active) throw new RangeError("Anatomy focus outside the current site");
  const name = requiredItem(catalog, focus).title;
  return (
    <svg
      className="ir-sites"
      viewBox="-34 0 908 560"
      width="100%"
      height="100%"
      role="group"
      aria-labelledby={prefix + "title"}
      aria-describedby={prefix + "description"}
    >
      <title id={prefix + "title"}>
        {site.title === name ? name : site.title + " · " + name}
      </title>
      <desc id={prefix + "description"}>
        {site.description} The ring marks the region relevant to {name}. This is
        one example setting. Positions and cell counts are schematic.
      </desc>
      <Paint prefix={prefix} />
      <g aria-hidden="true">
        <ellipse cx="420" cy="272" rx="340" ry="265" fill={fill("glow")} />
        <text
          x="420"
          y="58"
          fill="#b9cddd"
          textAnchor="middle"
          fontSize="21"
          fontWeight="550"
        >
          Example setting · {site.title}
        </text>
        <Illustration id={site.id} fill={fill} />
      </g>
      {[...regions(site, true, catalog), ...regions(site, false, catalog)].map(
        (region) => (
          <Region
            key={region.label}
            {...{ region, focus, catalog, inspect, progress }}
          />
        ),
      )}
      <g
        data-focus={focus}
        transform={`translate(${active[1]} ${active[2]})`}
        pointerEvents="none"
        aria-hidden="true"
      >
        <circle r="35" fill="none" stroke="#081121" strokeWidth="6" />
        <circle r="35" fill="none" stroke="#edfffa" strokeWidth="2.5" />
        <g className="site-halo" fill="none" stroke={sea} strokeLinecap="round">
          <circle
            r="41"
            strokeOpacity=".25"
            strokeWidth="9"
            strokeDasharray="12 52.4"
          />
          <circle r="41" strokeWidth="4" strokeDasharray="12 52.4" />
        </g>
      </g>
      <g aria-hidden="true" fill={sea}>
        <path d="M253 485H587" stroke={sea} strokeOpacity=".36" />
        <text
          x="420"
          y="517"
          textAnchor="middle"
          fontSize="25"
          fontWeight="650"
        >
          {name}
        </text>
      </g>
    </svg>
  );
}
