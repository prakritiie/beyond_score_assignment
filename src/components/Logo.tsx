import Image from "next/image";

/** The BeyondScore wordmark. Set the height; the width follows. */
export function Logo({ className = "h-5" }: { className?: string }) {
  return <Image src="/brand/beyondscore-v2.png" alt="BeyondScore" width={1108} height={120} loading="eager" className={`w-auto ${className}`} />;
}
