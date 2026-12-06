import data from "@/data/feed.json";
import type { Feed } from "./engine";

export const FEED = data as unknown as Feed;

/** The moment the simulated broadcast has reached. */
export const LIVE_MINUTE = 81;

export type Follow = { team: "F" | "B"; number: number };
export type Lead = "tactics" | "player" | "moments";
