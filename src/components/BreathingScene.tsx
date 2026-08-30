import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * The product demonstration, drawn rather than filmed: a child holding the
 * koala while its belly breathes.
 *
 * Everything visible is driven by one `breath` value in [0,1] so the glow, the
 * doll, the child's shoulders and the guide ring stay in lockstep - if they
 * drift apart the effect reads as animation rather than breathing.
 */

const INHALE_MS = 2200;
const EXHALE_MS = 3000;
const CYCLE_MS = INHALE_MS + EXHALE_MS;

/** Smooth 0 -> 1 -> 0 over one breath, easing at both turns like real breath. */
export const breathAt = (ms: number): number => {
  const t = ((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  const p = t < INHALE_MS ? t / INHALE_MS : 1 - (t - INHALE_MS) / EXHALE_MS;
  return 0.5 - 0.5 * Math.cos(Math.PI * p);
};

export interface BreathingSceneProps {
  /** Milliseconds since the scene's own start, so the cycle is continuous. */
  originMs: number;
  /** Draws the expanding breathing-guide rings around the doll. */
  showGuide?: boolean;
  /** 0 = wide, 1 = pushed in on the doll. */
  push?: number;
  /** Pixels to raise the figure, to clear copy in the lower third. */
  lift?: number;
}

const STARS = [
  [120, 190, 2.6], [250, 120, 1.8], [400, 210, 2.1], [700, 140, 2.4],
  [860, 250, 1.9], [960, 160, 2.8], [180, 380, 1.7], [910, 430, 2.2],
  [60, 300, 2.0], [520, 90, 1.6],
] as const;

export const BreathingScene: React.FC<BreathingSceneProps> = ({
  originMs,
  showGuide,
  push = 0,
  lift = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = originMs + (frame / fps) * 1000;

  const breath = breathAt(ms);

  // Fade the whole scene up rather than cutting to a lit frame.
  const entry = interpolate(frame, [0, 26], [0, 1], { extrapolateRight: 'clamp' });

  const glowOpacity = 0.42 + breath * 0.58;
  const glowScale = 1 + breath * 0.22;
  const bellyScale = 1 + breath * 0.07;
  const dollLift = -breath * 12;
  const chestLift = -breath * 7;
  const zoom = 1 + push * 0.16;

  return (
    <AbsoluteFill
      style={{
        background:
          'radial-gradient(120% 90% at 50% 18%, #2b2450 0%, #171339 45%, #0b0a22 100%)',
      }}
    >
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: entry }}>
        <svg
          viewBox="0 0 1080 1350"
          preserveAspectRatio="xMidYMid meet"
          style={{ width: '100%', height: '100%', transform: `scale(${zoom})` }}
        >
          <defs>
            <radialGradient id="moonGlow" cx="50%" cy="50%">
              <stop offset="0%" stopColor="#ffe9c2" stopOpacity="0.5" />
              <stop offset="60%" stopColor="#ffd79a" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#ffd79a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="bellyGlow" cx="50%" cy="50%">
              <stop offset="0%" stopColor="#fff3d0" stopOpacity="1" />
              <stop offset="28%" stopColor="#ffc25c" stopOpacity="0.92" />
              <stop offset="60%" stopColor="#ff8a3d" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#ff6a2a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="pyjama" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5566bd" />
              <stop offset="100%" stopColor="#39428a" />
            </linearGradient>
            <linearGradient id="blanket" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#33306e" />
              <stop offset="100%" stopColor="#1d1a45" />
            </linearGradient>
            <linearGradient id="fur" x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#d8d3cf" />
              <stop offset="100%" stopColor="#b3aca7" />
            </linearGradient>
            <filter id="soft" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="26" />
            </filter>
            <filter id="softer" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="52" />
            </filter>
          </defs>

          {/* ---- night sky ------------------------------------------------ */}
          {STARS.map(([x, y, r], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={r}
              fill="#e8ecff"
              opacity={0.35 + 0.45 * Math.abs(Math.sin(ms / (900 + i * 130) + i))}
            />
          ))}
          <circle cx="196" cy="214" r="240" fill="url(#moonGlow)" />
          <circle cx="196" cy="214" r="74" fill="#ffeccc" opacity="0.92" />
          <circle cx="168" cy="198" r="12" fill="#f0d9b6" opacity="0.5" />
          <circle cx="214" cy="242" r="8" fill="#f0d9b6" opacity="0.4" />

          <g transform={`translate(0 ${-lift})`}>
          {/* ---- warm light the doll throws into the room ------------------ */}
          <ellipse
            cx="540"
            cy="880"
            rx={430 * glowScale}
            ry={360 * glowScale}
            fill="url(#bellyGlow)"
            opacity={glowOpacity * 0.5}
            filter="url(#softer)"
          />

          {/* ---- bed ------------------------------------------------------- */}
          <path d="M -40 1240 Q 540 1120 1120 1240 L 1120 1720 L -40 1720 Z" fill="url(#blanket)" />
          <path
            d="M -40 1258 Q 300 1196 540 1232 Q 800 1272 1120 1218"
            fill="none"
            stroke="#4a4691"
            strokeWidth="5"
            opacity="0.45"
          />

          <ellipse cx="540" cy="1244" rx="330" ry="46" fill="#0a0820" opacity="0.5" filter="url(#soft)" />

          <g transform={`translate(0 ${chestLift})`}>
            {/* ---- child: torso and shoulders ----------------------------- */}
            <path
              d="M 300 1250 Q 300 900 540 878 Q 780 900 780 1250 Z"
              fill="url(#pyjama)"
            />

            {/* ---- child: head -------------------------------------------- */}
            <g transform="translate(540 470) rotate(-5)">
              {/* neck */}
              <rect x="-52" y="150" width="104" height="120" rx="46" fill="#e0a87f" />
              {/* ears */}
              <ellipse cx="-172" cy="26" rx="26" ry="34" fill="#f0bc95" />
              <ellipse cx="172" cy="26" rx="26" ry="34" fill="#f0bc95" />
              {/* face */}
              <path
                d="M -168 -18 Q -168 -196 0 -196 Q 168 -196 168 -18 Q 168 96 96 158 Q 42 200 0 200 Q -42 200 -96 158 Q -168 96 -168 -18 Z"
                fill="#f5c9a4"
              />
              {/* hair */}
              <path
                d="M -176 -20 Q -196 -224 0 -232 Q 196 -224 176 -20 Q 150 -96 96 -120 Q 20 -156 -76 -122 Q -142 -98 -176 -20 Z"
                fill="#4a3226"
              />
              <path
                d="M -176 -20 Q -190 -150 -120 -196 Q -150 -110 -140 -34 Z"
                fill="#5c4031"
                opacity="0.8"
              />
              {/* closed eyes */}
              <path d="M -96 24 Q -62 56 -28 24" fill="none" stroke="#4a3226" strokeWidth="9" strokeLinecap="round" />
              <path d="M 28 24 Q 62 56 96 24" fill="none" stroke="#4a3226" strokeWidth="9" strokeLinecap="round" />
              {/* brows */}
              <path d="M -104 -18 Q -64 -34 -26 -20" fill="none" stroke="#4a3226" strokeWidth="7" strokeLinecap="round" opacity="0.75" />
              <path d="M 26 -20 Q 64 -34 104 -18" fill="none" stroke="#4a3226" strokeWidth="7" strokeLinecap="round" opacity="0.75" />
              {/* nose + calm mouth */}
              <path d="M -8 62 Q 2 84 -10 92" fill="none" stroke="#d99e77" strokeWidth="7" strokeLinecap="round" />
              <path d="M -30 126 Q 0 146 30 126" fill="none" stroke="#c8785c" strokeWidth="8" strokeLinecap="round" />
              {/* underlight from the doll, strongest at the top of the breath */}
            <ellipse cx="0" cy="150" rx="150" ry="86" fill="#ffb066" opacity={0.1 + breath * 0.2} filter="url(#soft)" />
            {/* cheeks catch the doll's light */}
              <ellipse cx="-108" cy="86" rx="34" ry="22" fill="#ffb27f" opacity={0.3 + breath * 0.28} />
              <ellipse cx="108" cy="86" rx="34" ry="22" fill="#ffb27f" opacity={0.3 + breath * 0.28} />
            </g>
          </g>

          {/* ---- the doll -------------------------------------------------- */}
          <g transform={`translate(540 ${952 + dollLift})`}>
            {/* ears */}
            <circle cx="-176" cy="-150" r="76" fill="#c6c0bb" />
            <circle cx="176" cy="-150" r="76" fill="#c6c0bb" />
            <circle cx="-176" cy="-150" r="44" fill="#9fc4dc" />
            <circle cx="176" cy="-150" r="44" fill="#9fc4dc" />
            {/* body */}
            <ellipse cx="0" cy="46" rx="212" ry="196" fill="url(#fur)" />
            {/* head */}
            <ellipse cx="0" cy="-134" rx="164" ry="146" fill="url(#fur)" />
            {/* the head catches the belly light from below */}
            <ellipse cx="0" cy="-60" rx="150" ry="90" fill="#ffb066" opacity={0.12 + breath * 0.22} filter="url(#soft)" />
            {/* closed eyes + nose */}
            <path d="M -84 -146 Q -56 -118 -28 -146" fill="none" stroke="#6b5f57" strokeWidth="9" strokeLinecap="round" />
            <path d="M 28 -146 Q 56 -118 84 -146" fill="none" stroke="#6b5f57" strokeWidth="9" strokeLinecap="round" />
            <ellipse cx="0" cy="-86" rx="40" ry="34" fill="#6b4436" />
                                                
            {/* ---- the breathing belly ---------------------------------- */}
            <g transform={`scale(${bellyScale})`}>
              <ellipse cx="0" cy="52" rx="126" ry="112" fill="#e3ded9" />
              <ellipse
                cx="0"
                cy="52"
                rx={132 * glowScale}
                ry={118 * glowScale}
                fill="url(#bellyGlow)"
                opacity={glowOpacity}
                filter="url(#soft)"
              />
              {/* the spiral that lights up on the real doll */}
              <path
                d="M 0 52 m 0 -14 a 14 14 0 1 1 -14 14 a 28 28 0 1 1 28 28 a 44 44 0 1 1 -44 -44 a 60 60 0 1 1 60 -60"
                fill="none"
                stroke="#ffd79a"
                strokeWidth="9"
                strokeLinecap="round"
                opacity={0.5 + breath * 0.5}
              />
            </g>

            {/* ---- the child's arms, wrapped around the front ------------ */}
            {/* Stroked rather than outlined: a round-capped band reads as a
                soft pyjama sleeve and keeps an even thickness round the turn. */}
            <path
              d="M -282 -86 Q -336 140 -132 224"
              fill="none"
              stroke="#43509e"
              strokeWidth="98"
              strokeLinecap="round"
            />
            <path
              d="M 282 -86 Q 336 140 132 224"
              fill="none"
              stroke="#43509e"
              strokeWidth="98"
              strokeLinecap="round"
            />
            {/* cuffs */}
            <path d="M -168 214 Q -146 224 -122 226" fill="none" stroke="#5566bd" strokeWidth="96" strokeLinecap="round" opacity="0.55" />
            <path d="M 168 214 Q 146 224 122 226" fill="none" stroke="#5566bd" strokeWidth="96" strokeLinecap="round" opacity="0.55" />
            {/* hands clasped in front of the doll */}
            <ellipse cx="-64" cy="236" rx="76" ry="58" fill="#f0bc95" transform="rotate(-12 -64 236)" />
            <ellipse cx="64" cy="236" rx="76" ry="58" fill="#eeb68d" transform="rotate(12 64 236)" />
            <path d="M -18 206 Q 0 236 -14 264" fill="none" stroke="#d99e77" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
          </g>

          </g>

          {/* ---- breathing guide --------------------------------------- */}
          {showGuide ? (
            <g opacity="0.85">
              <circle
                cx="540"
                cy={952 - lift}
                r={300 + breath * 96}
                fill="none"
                stroke="#ffd79a"
                strokeWidth="3"
                opacity={0.16 + breath * 0.24}
              />
              <circle
                cx="540"
                cy={952 - lift}
                r={360 + breath * 118}
                fill="none"
                stroke="#ffd79a"
                strokeWidth="2"
                opacity={0.08 + breath * 0.16}
              />
            </g>
          ) : null}
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
