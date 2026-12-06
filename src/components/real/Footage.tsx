"use client";

import { useEffect, useState } from "react";
import { PrimaryButton } from "@/components/ui";
import type { Match } from "@/lib/real/server";
import { timecode } from "@/lib/real/analysis";

type Summary = Pick<Match, "id" | "fileName" | "teams" | "duration" | "status">;

const field = "w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm outline-none focus:border-accent-hi";

/** Reads a video's length in the browser before it is uploaded. */
function durationOf(file: File) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = () => URL.revokeObjectURL(url);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      done();
      resolve(video.duration);
    };
    video.onerror = () => {
      done();
      reject(new Error("This browser cannot read that video. Try MP4 or WebM."));
    };
    video.src = url;
  });
}

function Upload({ onCreated }: { onCreated: (id: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [teams, setTeams] = useState({ a: "", aColour: "", b: "", bColour: "" });
  const [sent, setSent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const ready = file && teams.a && teams.aColour && teams.b && teams.bColour && sent === null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !ready) return;
    setError("");
    try {
      const duration = await durationOf(file);
      if (!Number.isFinite(duration)) throw new Error("The video's length could not be read.");
      const query = new URLSearchParams({ ...teams, file: file.name, duration: String(duration) });
      // XMLHttpRequest, because fetch cannot report upload progress.
      const id = await new Promise<string>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `/api/matches?${query}`);
        request.setRequestHeader("content-type", file.type);
        request.upload.onprogress = (e) => setSent(e.lengthComputable ? e.loaded / e.total : 0);
        request.onload = () => {
          const data = JSON.parse(request.responseText || "{}");
          if (request.status === 201) resolve(data.id);
          else reject(new Error(data.error ?? "The upload failed."));
        };
        request.onerror = () => reject(new Error("The upload failed."));
        setSent(0);
        request.send(file);
      });
      const run = await fetch(`/api/matches/${id}/run`, { method: "POST" });
      if (!run.ok) setError((await run.json()).error);
      onCreated(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload failed.");
    } finally {
      setSent(null);
    }
  };

  const input = (key: keyof typeof teams, label: string, placeholder: string) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input className={field} value={teams[key]} placeholder={placeholder} maxLength={40} required onChange={(e) => setTeams((t) => ({ ...t, [key]: e.target.value }))} />
    </label>
  );

  return (
    <form onSubmit={submit} className="panel flex flex-col gap-4 p-5 sm:p-7">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-white/25 px-4 py-8 text-center transition hover:border-accent-hi focus-within:border-accent-hi">
        <span className="font-semibold">{file ? file.name : "Choose match footage"}</span>
        <span className="text-xs text-muted">MP4, WebM or MOV · up to 25 minutes and 600 MB</span>
        <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        {input("a", "First team", "Paulista University")}
        {input("aColour", "Their shirts", "orange-red shirts")}
        {input("b", "Second team", "University of Ottawa")}
        {input("bColour", "Their shirts", "white shirts")}
      </div>

      <PrimaryButton type="submit" disabled={!ready} className="disabled:cursor-default disabled:opacity-50">
        {sent === null ? "Upload and analyse" : `Uploading ${Math.round(sent * 100)}%`}
      </PrimaryButton>
      {error && (
        <p role="alert" className="text-sm text-accent-hi">
          {error}
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted">
        Use only footage you are allowed to use. The video is stored on this computer and sent to Google Gemini; on the free tier Google may use it to improve its products.
      </p>
    </form>
  );
}

export function Footage({ onOpen }: { onOpen: (id: string) => void }) {
  const [previous, setPrevious] = useState<Summary[]>([]);

  useEffect(() => {
    fetch("/api/matches")
      .then((res) => res.json())
      .then(setPrevious)
      .catch(() => setPrevious([]));
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <h1 className="font-display text-5xl leading-[0.9] font-black uppercase sm:text-6xl">
        Analyse <span className="text-accent">real footage</span>
      </h1>
      <p className="text-sm leading-relaxed text-muted">BeyondScore watches your video one minute at a time, logs what it can see and shows the evidence for anything it says.</p>
      <Upload onCreated={onOpen} />
      {previous.length > 0 && (
        <section aria-label="Earlier analyses" className="panel p-4">
          <h2 className="eyebrow mb-2 text-muted">Earlier analyses</h2>
          <ul className="divide-y divide-line">
            {previous.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onOpen(m.id)} className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-sm hover:text-accent-hi">
                  <span className="min-w-0 truncate font-semibold">
                    {m.teams.a.name} v {m.teams.b.name}
                  </span>
                  <span className="shrink-0 text-muted">
                    {timecode(m.duration)} · {m.status === "done" ? "analysed" : "unfinished"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
