"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  FileText,
  Filter,
  Calendar,
  CheckCircle,
  Clock,
  AlertCircle,
} from "lucide-react";
import { cn, statusColor, contentTypeLabel, formatRelativeDate } from "@/lib/utils";
import { ContentPiece } from "@/types/database";

type StatusFilter = "all" | "draft" | "approved" | "scheduled" | "published" | "failed";

export default function ContentPage() {
  const [pieces, setPieces] = useState<ContentPiece[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  useEffect(() => {
    // In production, this would fetch from an API endpoint that lists all content
    setLoading(false);
  }, []);

  const filtered =
    statusFilter === "all"
      ? pieces
      : pieces.filter((p) => p.status === statusFilter);

  const statusCounts = {
    all: pieces.length,
    draft: pieces.filter((p) => p.status === "draft").length,
    approved: pieces.filter((p) => p.status === "approved").length,
    scheduled: pieces.filter((p) => p.status === "scheduled").length,
    published: pieces.filter((p) => p.status === "published").length,
    failed: pieces.filter((p) => p.status === "failed").length,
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
          <h1 className="text-2xl font-bold text-gray-900">Content</h1>
          <p className="text-sm text-gray-500 mt-1">
            All generated content across your shows
          </p>
        </div>
      </div>

      {/* Status Filters */}
      <div className="flex gap-2 mb-6">
        {(
          ["all", "draft", "scheduled", "published", "failed"] as StatusFilter[]
        ).map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors",
              statusFilter === status
                ? "bg-indigo-100 text-indigo-700"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            )}
          >
            {status} ({statusCounts[status]})
          </button>
        ))}
      </div>

      {/* Content Table */}
      <div className="bg-white rounded-xl border border-gray-200">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No content yet
            </h3>
            <p className="text-sm text-gray-500">
              Upload an episode to generate content automatically
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200 text-left">
                <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">
                  Type
                </th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">
                  Preview
                </th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">
                  Scheduled
                </th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 uppercase">
                  Created
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filtered.map((piece) => (
                <tr
                  key={piece.id}
                  className="hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-gray-900">
                      {contentTypeLabel(piece.type)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-600 truncate max-w-xs">
                      {piece.body.slice(0, 100)}...
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={cn(
                        "text-xs font-medium px-2 py-0.5 rounded-full capitalize",
                        statusColor(piece.status)
                      )}
                    >
                      {piece.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {piece.scheduled_at
                      ? new Date(piece.scheduled_at).toLocaleString()
                      : "n/a"}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {formatRelativeDate(piece.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
