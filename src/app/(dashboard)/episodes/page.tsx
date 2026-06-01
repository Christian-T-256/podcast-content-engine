"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Upload,
  Mic,
  Clock,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import {
  cn,
  statusColor,
  formatRelativeDate,
  formatDuration,
} from "@/lib/utils";
import { Episode, Show } from "@/types/database";

export default function EpisodesPage() {
  const [episodes, setEpisodes] = useState<(Episode & { shows: Show })[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [selectedShowId, setSelectedShowId] = useState("");
  const [episodeTitle, setEpisodeTitle] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [showsRes] = await Promise.all([
        fetch("/api/shows"),
      ]);
      const showsData = await showsRes.json();
      setShows(showsData);
      if (showsData.length > 0) setSelectedShowId(showsData[0].id);
    } catch (error) {
      console.error("Failed to load data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload() {
    const file = fileInputRef.current?.files?.[0];
    if (!file || !selectedShowId || !episodeTitle) return;

    setUploading(true);
    setUploadProgress("Uploading audio file...");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("showId", selectedShowId);
      formData.append("title", episodeTitle);

      const res = await fetch("/api/episodes/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error);
      }

      const data = await res.json();
      setUploadProgress(
        "Processing pipeline started. You'll be notified when content is ready."
      );

      // Reset form
      setTimeout(() => {
        setUploadOpen(false);
        setUploading(false);
        setUploadProgress("");
        setEpisodeTitle("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        loadData();
      }, 3000);
    } catch (error) {
      setUploadProgress(
        `Upload failed: ${error instanceof Error ? error.message : "Unknown error"}`
      );
      setUploading(false);
    }
  }

  const statusIcons: Record<string, React.ReactNode> = {
    ingested: <Clock className="w-4 h-4" />,
    processing: <Loader2 className="w-4 h-4 animate-spin" />,
    transcribing: <Loader2 className="w-4 h-4 animate-spin" />,
    extracting: <Loader2 className="w-4 h-4 animate-spin" />,
    generating: <Loader2 className="w-4 h-4 animate-spin" />,
    generated: <CheckCircle className="w-4 h-4" />,
    published: <CheckCircle className="w-4 h-4" />,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Episodes</h1>
          <p className="text-sm text-gray-500 mt-1">
            Manage podcast episodes and their content
          </p>
        </div>
        <button
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Upload className="w-4 h-4" />
          Upload Episode
        </button>
      </div>

      {/* Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">
                Upload Episode
              </h2>
              <button
                onClick={() => setUploadOpen(false)}
                className="p-1 rounded hover:bg-gray-100"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {/* Show selector */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Show
                </label>
                <select
                  value={selectedShowId}
                  onChange={(e) => setSelectedShowId(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                >
                  {shows.map((show) => (
                    <option key={show.id} value={show.id}>
                      {show.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Episode title */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Episode Title
                </label>
                <input
                  type="text"
                  value={episodeTitle}
                  onChange={(e) => setEpisodeTitle(e.target.value)}
                  placeholder="e.g., Ep. 47: Building in Public"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              {/* File upload */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Audio/Video File
                </label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-indigo-400 transition-colors cursor-pointer"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600">
                    Click to select or drag and drop
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    MP3, WAV, MP4, AAC, OGG
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,video/mp4"
                    className="hidden"
                  />
                </div>
              </div>

              {uploadProgress && (
                <div
                  className={cn(
                    "text-sm p-3 rounded-lg",
                    uploadProgress.includes("failed")
                      ? "bg-red-50 text-red-700"
                      : "bg-blue-50 text-blue-700"
                  )}
                >
                  {uploadProgress}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => setUploadOpen(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={uploading || !episodeTitle || !selectedShowId}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                {uploading ? "Processing..." : "Upload & Process"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Episodes List */}
      <div className="bg-white rounded-xl border border-gray-200">
        {episodes.length === 0 ? (
          <div className="p-12 text-center">
            <Mic className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No episodes yet
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Upload your first episode or add an RSS feed to auto-detect new episodes
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {episodes.map((episode) => (
              <Link
                key={episode.id}
                href={`/episodes/${episode.id}`}
                className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
                    {statusIcons[episode.status]}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {episode.title}
                    </p>
                    <p className="text-xs text-gray-500">
                      {episode.shows?.name} &middot;{" "}
                      {formatRelativeDate(episode.created_at)}
                      {episode.duration_seconds &&
                        ` · ${formatDuration(episode.duration_seconds)}`}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "text-xs font-medium px-2.5 py-0.5 rounded-full capitalize",
                    statusColor(episode.status)
                  )}
                >
                  {episode.status}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
