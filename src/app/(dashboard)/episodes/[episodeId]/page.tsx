"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  RefreshCw,
  Calendar,
  Edit3,
  Loader2,
  Copy,
  Briefcase,
  MessageCircle,
  Mail,
  FileText,
  Video,
  Scissors,
  ListOrdered,
  X,
} from "lucide-react";
import { cn, statusColor, contentTypeLabel, formatDuration } from "@/lib/utils";
import { ClipCandidate, ContentPiece, Episode, Show } from "@/types/database";
import { LinkedInPreview, TwitterPreview, NewsletterPreview } from "@/components/previews/platform-previews";
import { ClipCandidates } from "@/components/clips/clip-candidates";

const TYPE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  linkedin_post: Briefcase,
  linkedin_carousel: Briefcase,
  tweet: MessageCircle,
  thread: MessageCircle,
  newsletter: Mail,
  show_notes: ListOrdered,
  youtube_description: Video,
  clip_description: Scissors,
  blog_post: FileText,
};

const TYPE_ORDER = [
  "linkedin_post",
  "linkedin_carousel",
  "tweet",
  "thread",
  "newsletter",
  "show_notes",
  "youtube_description",
  "blog_post",
  "clip_description",
];

export default function EpisodeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const episodeId = params.episodeId as string;

  const [episode, setEpisode] = useState<Episode & { shows: Show } | null>(null);
  const [contentPieces, setContentPieces] = useState<ContentPiece[]>([]);
  const [clipCandidates, setClipCandidates] = useState<ClipCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [regenerateId, setRegenerateId] = useState<string | null>(null);
  const [regenerateFeedback, setRegenerateFeedback] = useState("");
  const [activePreview, setActivePreview] = useState<string | null>(null);
  const [batchApproving, setBatchApproving] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("all");

  useEffect(() => {
    loadEpisode();
  }, [episodeId]);

  async function loadEpisode() {
    try {
      const res = await fetch(`/api/episodes/${episodeId}`);
      const data = await res.json();
      setEpisode(data.episode);
      setContentPieces(data.contentPieces || []);
      setClipCandidates(data.clipCandidates || []);
    } catch (error) {
      console.error("Failed to load episode:", error);
    } finally {
      setLoading(false);
    }
  }

  async function updateContent(id: string, updates: Partial<ContentPiece>) {
    const res = await fetch(`/api/content/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const updated = await res.json();
      setContentPieces((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...updated } : p))
      );
    }
  }

  async function approveContent(id: string) {
    await updateContent(id, { status: "approved" });
  }

  async function saveEdit(id: string) {
    await updateContent(id, { body: editText });
    setEditingId(null);
    setEditText("");
  }

  async function triggerRegenerate(id: string) {
    if (!regenerateFeedback.trim()) return;
    await fetch(`/api/content/${id}/regenerate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback: regenerateFeedback }),
    });
    setRegenerateId(null);
    setRegenerateFeedback("");
    // Reload after a short delay to pick up the new version
    setTimeout(loadEpisode, 3000);
  }

  async function batchApproveAll() {
    setBatchApproving(true);
    await fetch("/api/content/batch-approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ episodeId, schedulingStrategy: "spread" }),
    });
    await loadEpisode();
    setBatchApproving(false);
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
  }

  // Group content by type
  const grouped = contentPieces.reduce(
    (acc, piece) => {
      if (!acc[piece.type]) acc[piece.type] = [];
      acc[piece.type].push(piece);
      return acc;
    },
    {} as Record<string, ContentPiece[]>
  );

  // Only show latest version of each piece
  const latestPieces = contentPieces.filter((p) => {
    const sameTypePieces = contentPieces.filter(
      (cp) => cp.type === p.type && (cp.parent_id === p.id || cp.id === p.id || cp.parent_id === p.parent_id)
    );
    return !contentPieces.some((cp) => cp.parent_id === p.id);
  });

  const filteredTypes =
    activeFilter === "all"
      ? TYPE_ORDER.filter((t) => grouped[t])
      : [activeFilter].filter((t) => grouped[t]);

  const draftCount = contentPieces.filter((p) => p.status === "draft").length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!episode) {
    return (
      <div className="p-8 text-center">
        <p className="text-gray-500">Episode not found</p>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {episode.title}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {episode.shows?.name}
              {episode.duration_seconds &&
                ` · ${formatDuration(episode.duration_seconds)}`}
            </p>
            <span
              className={cn(
                "inline-block mt-2 text-xs font-medium px-2.5 py-0.5 rounded-full capitalize",
                statusColor(episode.status)
              )}
            >
              {episode.status}
            </span>
          </div>
          {draftCount > 0 && (
            <button
              onClick={batchApproveAll}
              disabled={batchApproving}
              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
              {batchApproving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCheck className="w-4 h-4" />
              )}
              Approve All ({draftCount})
            </button>
          )}
        </div>
      </div>

      {/* Clip Candidates — ranked by predicted short-form performance */}
      <ClipCandidates initial={clipCandidates} />

      {/* Content Type Filter */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        <button
          onClick={() => setActiveFilter("all")}
          className={cn(
            "px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors",
            activeFilter === "all"
              ? "bg-indigo-100 text-indigo-700"
              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
          )}
        >
          All ({contentPieces.length})
        </button>
        {TYPE_ORDER.filter((t) => grouped[t]).map((type) => {
          const Icon = TYPE_ICONS[type] || FileText;
          return (
            <button
              key={type}
              onClick={() => setActiveFilter(type)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors",
                activeFilter === type
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {contentTypeLabel(type)} ({grouped[type].length})
            </button>
          );
        })}
      </div>

      {/* Content Pieces */}
      <div className="space-y-4">
        {filteredTypes.map((type) =>
          grouped[type].map((piece) => (
            <div
              key={piece.id}
              className="bg-white rounded-xl border border-gray-200 overflow-hidden"
            >
              {/* Content Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 bg-gray-50/50">
                <div className="flex items-center gap-2">
                  {(() => {
                    const Icon = TYPE_ICONS[piece.type] || FileText;
                    return <Icon className="w-4 h-4 text-gray-500" />;
                  })()}
                  <span className="text-sm font-medium text-gray-700">
                    {contentTypeLabel(piece.type)}
                  </span>
                  {piece.version > 1 && (
                    <span className="text-xs text-gray-400">
                      v{piece.version}
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "text-xs font-medium px-2 py-0.5 rounded-full capitalize",
                    statusColor(piece.status)
                  )}
                >
                  {piece.status}
                </span>
              </div>

              {/* Content Body */}
              <div className="p-5">
                {editingId === piece.id ? (
                  <div>
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg p-3 text-sm min-h-[200px] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    />
                    <div className="flex justify-end gap-2 mt-3">
                      <button
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => saveEdit(piece.id)}
                        className="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed cursor-pointer hover:bg-gray-50 rounded-lg p-2 -m-2 transition-colors"
                    onClick={() => {
                      setEditingId(piece.id);
                      setEditText(piece.body);
                    }}
                  >
                    {piece.body}
                  </div>
                )}
              </div>

              {/* Preview */}
              {activePreview === piece.id && (
                <div className="px-5 pb-5">
                  <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-gray-500 uppercase">
                        Platform Preview
                      </span>
                      <button
                        onClick={() => setActivePreview(null)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {piece.type.startsWith("linkedin") && (
                      <LinkedInPreview
                        text={piece.body}
                        authorName={episode.shows?.name || ""}
                      />
                    )}
                    {(piece.type === "tweet" || piece.type === "thread") && (
                      <TwitterPreview
                        text={piece.body}
                        authorName={episode.shows?.name || ""}
                      />
                    )}
                    {piece.type === "newsletter" && (
                      <NewsletterPreview text={piece.body} />
                    )}
                  </div>
                </div>
              )}

              {/* Regenerate Feedback */}
              {regenerateId === piece.id && (
                <div className="px-5 pb-5">
                  <div className="border border-gray-200 rounded-lg p-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      What should change?
                    </label>
                    <textarea
                      value={regenerateFeedback}
                      onChange={(e) => setRegenerateFeedback(e.target.value)}
                      placeholder="e.g., Make it more casual, focus on the story about X, shorter..."
                      className="w-full border border-gray-300 rounded-lg p-2 text-sm min-h-[80px] focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    />
                    <div className="flex justify-end gap-2 mt-2">
                      <button
                        onClick={() => setRegenerateId(null)}
                        className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => triggerRegenerate(piece.id)}
                        disabled={!regenerateFeedback.trim()}
                        className="px-3 py-1.5 text-sm bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-50"
                      >
                        Regenerate
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-1 px-5 py-3 border-t border-gray-100 bg-gray-50/30">
                {piece.status === "draft" && (
                  <button
                    onClick={() => approveContent(piece.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-green-700 bg-green-50 rounded-lg hover:bg-green-100 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                <button
                  onClick={() => {
                    setEditingId(piece.id);
                    setEditText(piece.body);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  onClick={() =>
                    setRegenerateId(
                      regenerateId === piece.id ? null : piece.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-orange-600 bg-orange-50 rounded-lg hover:bg-orange-100 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                </button>
                <button
                  onClick={() =>
                    setActivePreview(
                      activePreview === piece.id ? null : piece.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-purple-600 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors"
                >
                  Preview
                </button>
                <button
                  onClick={() => copyToClipboard(piece.body)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors ml-auto"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
