import type { SVGProps } from "react";

/*
 * With U logo, traced from the brand reference (withu-design/logo-ref.jpg, 417x120).
 * There is no designer SVG, so this inline SVG is the logo. To swap it, replace the paths
 * (or the whole component) and keep the props (className, title).
 */
const VIEW_BOX = "10 13 394 99";

/** "With" in the primary colour. */
const WITH = [
  // W
  "M12 16H36L48 68 64 16H88L104 68 116 16H140L114 109H94L76 55 58 109H38Z",
  // i (stem; the dot is a circle below)
  "M152 37H172V109H152Z",
  // t
  "M194 23H216V37H228V55H216V84Q216 92 224 92H232V106Q228 111 220 111Q194 111 194 88V55H186V37H194Z",
  // h
  "M240 16H262V44Q270 36 284 36Q310 36 310 62V109H288V66Q288 54 276 54Q262 54 262 66V109H240Z",
];

/** The "U" in the highlight colour: the letter, and the curved base under it. */
const U_LETTER =
  "M322 14H326Q346 14 346 34V56A16 16 0 0 0 378 56V34Q378 14 398 14H402V62C402 80 384 93 362 93C340 93 322 80 322 62Z";
const U_BASE =
  "M322 88Q322 84 325 85C340 95 350 99 362 99C374 99 384 95 399 85Q402 84 402 88V104Q402 107 399 107H325Q322 107 322 104Z";

type LogoProps = SVGProps<SVGSVGElement> & {
  /** Accessible name, e.g. the translated app name. */
  title?: string;
};

/** Default size is 33px high (as in the designs); set another height with className. */
export function Logo({ title = "With U", className, ...props }: LogoProps) {
  return (
    <svg
      viewBox={VIEW_BOX}
      role="img"
      aria-label={title}
      className={`h-[2.0625rem] w-auto shrink-0 ${className ?? ""}`}
      {...props}
    >
      <title>{title}</title>
      <g className="fill-primary">
        {WITH.map((d) => (
          <path key={d} d={d} />
        ))}
        <circle cx="161" cy="22.5" r="8.5" />
      </g>
      <g className="fill-highlight">
        <path d={U_LETTER} />
        <path d={U_BASE} />
      </g>
    </svg>
  );
}
