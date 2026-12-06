/** Crests for the two invented clubs. Drawn here, so no real badge or logo is used. */
import type { TeamId } from "@/lib/engine";

const SHIELD = "M24 1l21 7v18c0 13-9 21-21 25C12 47 3 39 3 26V8z";

export function Crest({ team, className = "size-10" }: { team: TeamId; className?: string }) {
  const ink = "#0e1220";
  return (
    <svg aria-hidden viewBox="0 0 48 52" className={className}>
      <path d={SHIELD} fill={team === "F" ? "#f5f5f7" : "#8cbaff"} />
      <path d="M24 5l17 5.700v15.500c0 10-7 17-17 20.500C14 43.200 7 36.200 7 26.200V10.700z" fill="none" stroke={ink} strokeOpacity=".3" />
      {team === "F" ? (
        // diving falcon
        <path d="M9 15c8 1 12 4 15 9 3-5 7-8 15-9-3 4-6 6-9 7 2 1 4 0 6-1-3 5-7 7-10 8l-2 11-2-11c-3-1-7-3-10-8 2 1 4 2 6 1-3-1-6-3-9-7z" fill={ink} />
      ) : (
        // horns and head
        <>
          <path d="M9 13c0 8 4 11 10 11h10c6 0 10-3 10-11 3 9 0 17-8 17l-3 10-4 4-4-4-3-10c-8 0-11-8-8-17z" fill={ink} />
          <circle cx="20" cy="30" r="1.600" fill="#8cbaff" />
          <circle cx="28" cy="30" r="1.600" fill="#8cbaff" />
        </>
      )}
    </svg>
  );
}
