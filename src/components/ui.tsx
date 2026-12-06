"use client";

import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import { Icon } from "./icons";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Children of a `stagger` container animate in one after another. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.03 } },
};

export const rise: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
};

export function PrimaryButton({
  className = "",
  children,
  ...props
}: Omit<HTMLMotionProps<"button">, "children"> & { children: React.ReactNode }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      className={`group flex w-full cursor-pointer items-center justify-between rounded-full bg-accent py-2 pr-2 pl-6 text-[0.95rem] font-semibold text-white shadow-[0_14px_40px_-14px_rgb(225_10_23)] transition-colors hover:bg-[#f01320] ${className}`}
      {...props}
    >
      {children}
      <span className="grid size-11 place-items-center rounded-full bg-white text-accent transition-transform group-hover:translate-x-0.5">
        <Icon name="arrow" />
      </span>
    </motion.button>
  );
}

/** Section title with the reference's short underline. */
export function Title({ children, aside }: { children: React.ReactNode; aside?: string }) {
  return (
    <motion.div variants={rise} className="flex items-end justify-between gap-3">
      <h2 className="font-display text-2xl font-bold tracking-tight">
        {children}
        <span className="mt-2 block h-[3px] w-10 rounded-full bg-accent" />
      </h2>
      {aside && <span className="pb-1 text-xs text-muted">{aside}</span>}
    </motion.div>
  );
}
