import { HAIR_COLORS, SKIN_TONES, type FaceLook } from "../content/faces";
import { css } from "./palette";

const INK = "#1f4e5a";
const RED = "#d9483b";
const ELDER_HAIR = "#c9c3b8";

/** A head-and-shoulders portrait in SVG, from the same face parts the scene draws (GDD Section 18). */
export function Face({ look, size = 48, elder = false, shirt = "#3e7a86", label }: { look: FaceLook; size?: number; elder?: boolean; shirt?: string; label?: string }) {
  const skin = css(SKIN_TONES[look.skin] ?? SKIN_TONES[0]);
  const hair = elder ? ELDER_HAIR : css(HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0]);
  const u = 6;
  const hy = -2;
  const top = hy - 1.9 * u;
  const head = (() => {
    switch (look.head) {
      case "square":
        return <rect x={-1.75 * u} y={hy - 1.8 * u} width={3.5 * u} height={3.6 * u} rx={u} />;
      case "oval":
        return <ellipse cx={0} cy={hy} rx={1.65 * u} ry={1.95 * u} />;
      case "long":
        return <rect x={-1.55 * u} y={hy - 2 * u} width={3.1 * u} height={4 * u} rx={1.5 * u} />;
      case "wide":
        return <ellipse cx={0} cy={hy + 0.1 * u} rx={2.05 * u} ry={1.7 * u} />;
      case "heart":
        return <polygon points={[[-1.9, -0.9], [-1.2, -1.9], [1.2, -1.9], [1.9, -0.9], [1.3, 1.1], [0, 1.9], [-1.3, 1.1]].map(([x, y]) => `${x! * u},${hy + y! * u}`).join(" ")} />;
      default:
        return <circle cx={0} cy={hy} r={1.85 * u} />;
    }
  })();
  const back = (() => {
    switch (look.hair) {
      case "long":
        return <rect x={-2 * u} y={hy - 1.6 * u} width={4 * u} height={3.8 * u} rx={1.4 * u} fill={hair} />;
      case "braids":
        return (
          <g fill={hair}>
            <rect x={-2.3 * u} y={hy - 0.4 * u} width={0.8 * u} height={3 * u} rx={0.4 * u} />
            <rect x={1.5 * u} y={hy - 0.4 * u} width={0.8 * u} height={3 * u} rx={0.4 * u} />
          </g>
        );
      case "ponytail":
        return <ellipse cx={2 * u} cy={hy - 0.6 * u} rx={0.6 * u} ry={1.4 * u} fill={hair} />;
      default:
        return null;
    }
  })();
  const front = (() => {
    switch (look.hair) {
      case "coily":
        return <g fill={hair}>{[-3, -2, -1, 0, 1, 2, 3].map((i) => <circle key={i} cx={i * 0.55 * u} cy={top + 0.15 * u + Math.abs(i) * 0.25 * u} r={0.75 * u} />)}</g>;
      case "curly":
        return (
          <g fill={hair}>
            {[-2, -1, 0, 1, 2].map((i) => <circle key={i} cx={i * 0.75 * u} cy={top + 0.2 * u + Math.abs(i) * 0.2 * u} r={0.65 * u} />)}
            <circle cx={-1.7 * u} cy={hy - 0.5 * u} r={0.55 * u} />
            <circle cx={1.7 * u} cy={hy - 0.5 * u} r={0.55 * u} />
          </g>
        );
      case "short":
      case "long":
      case "braids":
        return <rect x={-1.8 * u} y={top - 0.15 * u} width={3.6 * u} height={1.3 * u} rx={0.6 * u} fill={hair} />;
      case "crop":
        return <rect x={-1.6 * u} y={top} width={3.2 * u} height={0.8 * u} rx={0.4 * u} fill={hair} />;
      case "ponytail":
        return <rect x={-1.7 * u} y={top - 0.2 * u} width={3.4 * u} height={1.4 * u} rx={0.7 * u} fill={hair} />;
      case "sidePart":
        return <polygon fill={hair} points={`${-1.8 * u},${hy - 0.6 * u} ${-1.6 * u},${top - 0.2 * u} ${1.7 * u},${top - 0.1 * u} ${1.8 * u},${hy - u} ${-0.2 * u},${hy - 1.3 * u}`} />;
      case "bun":
        return (
          <g fill={hair}>
            <rect x={-1.75 * u} y={top - 0.1 * u} width={3.5 * u} height={1.2 * u} rx={0.6 * u} />
            <circle cx={0} cy={top - 0.5 * u} r={0.9 * u} />
          </g>
        );
      case "messy":
        return <polygon fill={hair} points={[[-2, hy - 0.8 * u], [-1.5, top - 0.6 * u], [-0.6, top], [0, top - 0.8 * u], [0.7, top], [1.6, top - 0.5 * u], [2, hy - 0.8 * u], [1.2, hy - 1.4 * u], [-1.2, hy - 1.4 * u]].map(([x, y]) => `${x! * u},${y}`).join(" ")} />;
      case "bob":
        return <path fill={hair} d={`M${-2 * u},${top + 2.2 * u} V${top + 0.8 * u} a${2 * u},${u} 0 0 1 ${4 * u},0 V${top + 2.2 * u} H${1.2 * u} V${top + 1.3 * u} H${-1.2 * u} V${top + 2.2 * u} Z`} />;
      default:
        return null;
    }
  })();
  const ex = 0.6 * u;
  const eyes = (() => {
    switch (look.eyes) {
      case "round":
        return <g fill={INK}><circle cx={-ex} cy={hy} r={0.32 * u} /><circle cx={ex} cy={hy} r={0.32 * u} /></g>;
      case "sleepy":
        return <path stroke={INK} stroke-width={1.1} d={`M${-ex - 0.3 * u},${hy} h${0.6 * u} M${ex - 0.3 * u},${hy} h${0.6 * u}`} />;
      case "wide":
        return (
          <g>
            <circle cx={-ex} cy={hy} r={0.42 * u} fill="#fff" stroke={INK} stroke-width={0.8} />
            <circle cx={ex} cy={hy} r={0.42 * u} fill="#fff" stroke={INK} stroke-width={0.8} />
            <circle cx={-ex} cy={hy} r={0.18 * u} fill={INK} />
            <circle cx={ex} cy={hy} r={0.18 * u} fill={INK} />
          </g>
        );
      case "smile":
        return <path fill="none" stroke={INK} stroke-width={1.1} d={`M${-ex - 0.3 * u},${hy + 0.1 * u} q${0.3 * u},${-0.45 * u} ${0.6 * u},0 M${ex - 0.3 * u},${hy + 0.1 * u} q${0.3 * u},${-0.45 * u} ${0.6 * u},0`} />;
      case "lash":
        return (
          <g>
            <circle cx={-ex} cy={hy} r={0.26 * u} fill={INK} />
            <circle cx={ex} cy={hy} r={0.26 * u} fill={INK} />
            <path stroke={INK} stroke-width={0.9} d={`M${-ex - 0.4 * u},${hy - 0.35 * u} l${0.3 * u},${0.1 * u} M${ex + 0.4 * u},${hy - 0.35 * u} l${-0.3 * u},${0.1 * u}`} />
          </g>
        );
      default:
        return <g fill={INK}><circle cx={-ex} cy={hy} r={0.24 * u} /><circle cx={ex} cy={hy} r={0.24 * u} /></g>;
    }
  })();
  const accessory = (() => {
    switch (look.accessory) {
      case "glasses":
        return <g fill="none" stroke={INK} stroke-width={0.9}><circle cx={-ex} cy={hy} r={0.55 * u} /><circle cx={ex} cy={hy} r={0.55 * u} /><path d={`M${-ex + 0.55 * u},${hy} H${ex - 0.55 * u}`} /></g>;
      case "beard":
        return <path fill={hair} d={`M${-1.5 * u},${hy + 0.4 * u} A${1.5 * u},${1.5 * u} 0 0 0 ${1.5 * u},${hy + 0.4 * u} Z`} />;
      case "freckles":
        return <g fill={RED}>{[[-1, 0.5], [-0.7, 0.75], [0.7, 0.75], [1, 0.5]].map(([x, y], i) => <circle key={i} cx={x! * u} cy={hy + y! * u} r={0.12 * u} />)}</g>;
      default:
        return null;
    }
  })();
  return (
    <svg class="face" width={size} height={size} viewBox="-15 -17 30 32" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect x={-12} y={7} width={24} height={14} rx={6} fill={shirt} stroke={INK} stroke-width={1.2} />
      {look.accessory === "scarf" && <rect x={-10} y={6.4} width={20} height={4} rx={2} fill={RED} />}
      {back}
      <g fill={skin} stroke={INK} stroke-width={1.2}>
        {head}
      </g>
      {front}
      {eyes}
      <path fill="none" stroke={INK} stroke-width={1} d={`M${0.55 * u * Math.cos(0.2)},${hy + 0.6 * u + 0.55 * u * Math.sin(0.2)} A${0.55 * u},${0.55 * u} 0 0 1 ${-0.55 * u * Math.cos(0.2)},${hy + 0.6 * u + 0.55 * u * Math.sin(0.2)}`} />
      {accessory}
    </svg>
  );
}
