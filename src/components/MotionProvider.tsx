"use client";

import { MotionConfig } from "motion/react";

/**
 * motion drives its animations from JavaScript, so the CSS reduced-motion
 * override in globals.css never reaches them. reducedMotion="user" makes every
 * motion component honour the OS setting: transforms jump to their end state.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
