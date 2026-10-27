"use client";

import { useState } from "react";
import { Scissors, Check, X, Film, Quote } from "lucide-react";
import { cn } from "@/lib/utils";
import { ClipCandidate, ClipScores } from "@/types/database";

const AXES: { key: keyof ClipScores; label: string }[] = [
  { key: "hook", label: "Hook" },
  { key: "emotion", label: "Emotion" },
  { key: "controversy", label: "Controversy" },
  { key: "humor", label: "Humor" },
  { key: "payoff", label: "Payoff" },
  { key: "standalone", label: "Standalone" },
  { key: "quotability", label: "Quotable" },
];

function barColor(n: number) {
  if (n >= 85) return "bg-green-500";
  if (n >= 70) return "bg-lime-500";
  if (n >= 50) return "bg-amber-500";
  return "bg-gray-300";
}

function overallBadge(n: number) {
  if (n >= 85) return "bg-green-600";
  if (n >= 70) return "bg-lime-600";
  if (n >= 50) return "bg-amber-600";
  return "bg-gray-400";
}

export function ClipCandidates({ initial }: { initial: ClipCandidate[] }) {
  const [clips, setClips] = useState<ClipCandidate[]>(initial);

  async function setStatus(id: string, status: ClipCandidate["status"]) {
    const prev = clips;
    setClips((cs) => cs.map((c) => (c.id === id ? { ...c, status } : c)));
    const res = await fetch(`/api/clips/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) setClips(prev); // revert on failure
  }

  if (clips.length === 0) return null;

  return (
    <div className="mb-10">
      <div className="flex items-center gap-2 mb-4">
        <Scissors className="w-5 h-5 text-indigo-600" />
        <h2 className="text-lg font-semibold text-gray-900">Clip Candidates</h2>
        <span className="text-sm text-gray-400">({clips.length})</span>
        <span className="ml-2 text-xs text-gray-400">
          ranked by predicted short-form performance
        </span>
      </div>

      <div className="space-y-4">
        {clips.map((clip, i) => (
          <div
            key={clip.id}
            className={cn(
              "bg-white rounded-xl border overflow-hidden transition-opacity",
              clip.status === "rejected"
                ? "border-gray-200 opacity-50"
                : "border-gray-200"
            )}
          >
            {/* Header: rank, overall score, title, time window */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 bg-gray-50/50">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xs font-mono text-gray-400">
                  #{i + 1}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center justify-center min-w-[2.75rem] h-7 px-2 rounded-md text-sm font-bold text-white",
                    overallBadge(clip.overall)
                  )}
                >
                  {clip.overall}
                </span>
                <span className="text-sm font-medium text-gray-800 truncate">
                  {clip.title}
                </span>
              </div>
              <span className="text-xs text-gray-400 font-mono whitespace-nowrap ml-3">
                {clip.start_time} to {clip.end_time}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {/* Axis scores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2">
                {AXES.map(({ key, label }) => {
                  const v = clip.scores?.[key] ?? 0;
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-[11px] text-gray-500 mb-0.5">
                        <span>{label}</span>
                        <span className="font-medium text-gray-700">{v}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={cn("h-full rounded-full", barColor(v))}
                          style={{ width: `${v}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Rationale */}
              {clip.rationale && (
                <p className="text-sm text-gray-600 italic">{clip.rationale}</p>
              )}

              {/* Transcript excerpt */}
              <div className="flex gap-2 text-sm text-gray-700 bg-gray-50 rounded-lg p-3">
                <Quote className="w-4 h-4 text-gray-300 shrink-0 mt-0.5" />
                <span className="whitespace-pre-wrap leading-relaxed">
                  {clip.transcript_excerpt}
                </span>
              </div>

              {/* Caption emphasis */}
              {clip.caption_emphasis?.length > 0 && (
                <div>
                  <p className="text-[11px] font-medium text-gray-400 uppercase mb-1.5">
                    Caption emphasis
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {clip.caption_emphasis.map((w, idx) => (
                      <span
                        key={idx}
                        className="text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* B-roll prompts */}
              {clip.broll_prompts?.length > 0 && (
                <div>
                  <p className="text-[11px] font-medium text-gray-400 uppercase mb-1.5 flex items-center gap-1">
                    <Film className="w-3 h-3" /> B-roll / AI-visual prompts
                  </p>
                  <ul className="space-y-1">
                    {clip.broll_prompts.map((p, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-gray-600 pl-3 border-l-2 border-purple-200"
                      >
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1 px-5 py-3 border-t border-gray-100 bg-gray-50/30">
              <span
                className={cn(
                  "text-xs font-medium px-2 py-0.5 rounded-full capitalize mr-auto",
                  clip.status === "approved"
                    ? "bg-green-100 text-green-700"
                    : clip.status === "rejected"
                      ? "bg-red-100 text-red-700"
                      : "bg-gray-100 text-gray-600"
                )}
              >
                {clip.status}
              </span>
              {clip.status !== "approved" && (
                <button
                  onClick={() => setStatus(clip.id, "approved")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-green-700 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" /> Approve
                </button>
              )}
              {clip.status !== "rejected" && (
                <button
                  onClick={() => setStatus(clip.id, "rejected")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
