import { motion } from "framer-motion";
import { springs } from "@/lib/motion";
import { AVERAGE_BODY, estimateBody, LIMITS, type Body } from "@/lib/size-fit";
import type { Wear } from "@/lib/size-chart";

const MIDDLE = 58;
const FLOOR = 212;
const SHORTEST = 146;
const TALLEST = 198;
const TICKS = 14;

/** Half of the width seen from the front, as a share of the measurement around the body. */
const HALF_WIDTH = { chest: 0.165, waist: 0.152, hips: 0.172 };
const SHOULDERS = { Men: 0.215, Women: 0.198 };
const ACTIVE = "fill-accent/30 stroke-accent-rose";
const QUIET = "fill-foreground/[0.04] stroke-foreground/45";

/** Above 1, a slim or broad build is drawn a little stronger than life, or a small drawing hides it. */
const EMPHASIS = 1.7;

/** Measurements to draw, compared with an average body of the same height. */
function getDrawnBody(body: Body) {
  const real = estimateBody(body);
  const average = estimateBody(AVERAGE_BODY[body.department]);
  const stretch = body.height / AVERAGE_BODY[body.department].height;
  const emphasise = (area: "chest" | "waist" | "hips" | "thigh") => {
    const usual = average[area] * stretch;
    return usual * (real[area] / usual) ** EMPHASIS;
  };
  return { chest: emphasise("chest"), waist: emphasise("waist"), hips: emphasise("hips"), thigh: emphasise("thigh") };
}

function drawBody(body: Body) {
  const cm = getDrawnBody(body);
  const share = (body.height - LIMITS.height.min) / (LIMITS.height.max - LIMITS.height.min);
  const tall = SHORTEST + share * (TALLEST - SHORTEST);
  const head = tall / 8;
  const top = FLOOR - tall;
  const scale = tall / body.height;
  const at = (heads: number) => top + heads * head;
  const chest = cm.chest * HALF_WIDTH.chest * scale;
  const waist = cm.waist * HALF_WIDTH.waist * scale;
  const hips = cm.hips * HALF_WIDTH.hips * scale;
  const shoulders = Math.max(cm.chest * SHOULDERS[body.department] * scale, chest + 3);
  const thigh = Math.min(cm.thigh * 0.31 * scale, hips - 1);
  const [neckY, shoulderY, chestY, waistY, hipY, crotchY] = [1.18, 1.5, 2.3, 3.25, 4.05, 4.45].map(at);

  // Down one side of the body and back up the other, so the outline is a single line.
  const x = (side: 1 | -1, half: number) => MIDDLE + side * half;
  const torso = `M ${x(1, head * 0.22)} ${at(0.92)}
      C ${x(1, head * 0.22)} ${neckY + head * 0.1} ${x(1, shoulders * 0.55)} ${shoulderY - head * 0.12} ${x(1, shoulders * 0.86)} ${shoulderY}
      C ${x(1, shoulders * 1.02)} ${shoulderY + head * 0.08} ${x(1, shoulders)} ${shoulderY + head * 0.35} ${x(1, chest)} ${chestY}
      C ${x(1, chest * 0.98)} ${chestY + head * 0.45} ${x(1, waist)} ${waistY - head * 0.4} ${x(1, waist)} ${waistY}
      C ${x(1, waist)} ${waistY + head * 0.35} ${x(1, hips)} ${hipY - head * 0.45} ${x(1, hips)} ${hipY}
      Q ${x(1, hips * 0.55)} ${crotchY} ${MIDDLE} ${crotchY}
      Q ${x(-1, hips * 0.55)} ${crotchY} ${x(-1, hips)} ${hipY}
      C ${x(-1, hips)} ${hipY - head * 0.45} ${x(-1, waist)} ${waistY + head * 0.35} ${x(-1, waist)} ${waistY}
      C ${x(-1, waist)} ${waistY - head * 0.4} ${x(-1, chest * 0.98)} ${chestY + head * 0.45} ${x(-1, chest)} ${chestY}
      C ${x(-1, shoulders)} ${shoulderY + head * 0.35} ${x(-1, shoulders * 1.02)} ${shoulderY + head * 0.08} ${x(-1, shoulders * 0.86)} ${shoulderY}
      C ${x(-1, shoulders * 0.55)} ${shoulderY - head * 0.12} ${x(-1, head * 0.22)} ${neckY + head * 0.1} ${x(-1, head * 0.22)} ${at(0.92)}`;
  const leg = (side: 1 | -1) => `M ${x(side, hips)} ${hipY}
      C ${x(side, hips * 1.02)} ${crotchY + head * 0.5} ${x(side, thigh * 1.05)} ${at(5.4)} ${x(side, thigh * 0.8)} ${at(6)}
      C ${x(side, thigh * 0.95)} ${at(6.6)} ${x(side, thigh * 0.7)} ${at(7.2)} ${x(side, thigh * 0.62)} ${FLOOR - 3}
      Q ${x(side, thigh * 0.7)} ${FLOOR} ${x(side, thigh * 0.45)} ${FLOOR} Q ${x(side, thigh * 0.24)} ${FLOOR} ${x(side, thigh * 0.28)} ${FLOOR - 3}
      C ${x(side, thigh * 0.2)} ${at(7.1)} ${x(side, thigh * 0.12)} ${at(6.6)} ${x(side, thigh * 0.22)} ${at(6)}
      C ${x(side, thigh * 0.16)} ${at(5.4)} ${x(side, 0.6)} ${at(5)} ${MIDDLE} ${crotchY}
      Q ${x(side, hips * 0.55)} ${crotchY} ${x(side, hips)} ${hipY} Z`;
  const arm = (side: 1 | -1) => `M ${MIDDLE + side * (shoulders - 1.5)} ${shoulderY + head * 0.3}
      Q ${MIDDLE + side * (shoulders + 4)} ${chestY + head * 0.4} ${MIDDLE + side * (Math.max(shoulders, hips) + 5)} ${at(4.25)}`;

  return {
    top,
    head: { cy: at(0.52), ry: head * 0.5, rx: head * 0.38 },
    torso,
    legs: [leg(-1), leg(1)],
    arms: [arm(-1), arm(1)],
  };
}

/** Grows, widens and narrows with the numbers. The part this piece covers is gold. */
export function BodyFigure({ body, wear }: { body: Body; wear: Wear }) {
  const drawing = drawBody(body);
  const torso = wear === "bottom" ? QUIET : ACTIVE;
  const legs = wear === "top" ? QUIET : ACTIVE;
  const shared = { initial: false, transition: springs.smooth, strokeWidth: 1, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 112 222" aria-hidden="true" className="h-full w-full">
      <g className="stroke-foreground/30" strokeWidth="0.8">
        <line x1="8" x2="8" y1="10" y2={FLOOR} />
        {Array.from({ length: TICKS + 1 }, (_, index) => {
          const y = FLOOR - (index * (FLOOR - 10)) / TICKS;
          return <line key={index} x1="8" x2={index % 2 === 0 ? 14 : 11} y1={y} y2={y} />;
        })}
      </g>
      <motion.g initial={false} animate={{ y: drawing.top }} transition={springs.smooth}>
        <line x1="8" x2="104" y1="0" y2="0" strokeDasharray="2.5 2.5" strokeWidth="1" className="stroke-accent-rose" />
        <circle cx="8" cy="0" r="2.2" className="fill-accent" />
      </motion.g>
      {drawing.arms.map((path, index) => (
        <motion.path key={index} {...shared} animate={{ d: path }} strokeWidth={5} strokeLinecap="round" fill="none" className="stroke-foreground/15" />
      ))}
      {drawing.legs.map((path, index) => <motion.path key={index} {...shared} animate={{ d: path }} className={legs} />)}
      <motion.path {...shared} animate={{ d: drawing.torso }} className={torso} />
      <motion.ellipse {...shared} cx={MIDDLE} animate={drawing.head} className={QUIET} />
    </svg>
  );
}
