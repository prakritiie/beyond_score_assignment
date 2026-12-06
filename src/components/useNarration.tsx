"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { RecapLength } from "@/lib/engine";
import type { Follow } from "@/lib/feed";

type Request = ({ kind: "change" | "story" | "recap"; minute: number; length?: RecapLength } & Follow) | { kind: "story" | "recap"; cutoff: number; length?: RecapLength; side: "a" | "b"; shirt: number | null };
type Reply = { text: string; source: "ai" | "written" };

const cache = new Map<string, Reply>();

/** Written text shows at once; the AI wording replaces it if it arrives and passes the checks. */
function useNarration(request: Request, written: string, endpoint: string): Reply {
  const key = JSON.stringify(request);
  const cacheId = `${endpoint}${key}`;
  const [fetched, setFetched] = useState<{ key: string; reply: Reply } | null>(null);

  useEffect(() => {
    if (cache.has(cacheId)) return;
    const controller = new AbortController();
    // A short wait, so dragging through the match does not fire a request per minute.
    const timer = setTimeout(() => {
      fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: key, signal: controller.signal })
        .then((res) => (res.ok ? (res.json() as Promise<Reply>) : Promise.reject(new Error(String(res.status)))))
        .then((reply) => {
          cache.set(cacheId, reply);
          setFetched({ key, reply });
        })
        .catch(() => {
          // The written text is already on screen.
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, cacheId, endpoint]);

  return cache.get(cacheId) ?? (fetched?.key === key ? fetched.reply : { text: written, source: "written" });
}

export function Narration({ request, written, className = "", endpoint = "/api/narrate" }: { request: Request; written: string; className?: string; endpoint?: string }) {
  const reply = useNarration(request, written, endpoint);
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={reply.text} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="leading-relaxed">
          {reply.text}
        </motion.p>
      </AnimatePresence>
      <p className="mt-2 text-xs text-muted">{reply.source === "ai" ? "Worded by AI from the match data" : "Written from the match data"}</p>
    </div>
  );
}
