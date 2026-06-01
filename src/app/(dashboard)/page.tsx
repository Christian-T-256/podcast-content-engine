"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mic, FileText, Clock, CheckCircle, AlertCircle, Upload } from "lucide-react";
import { cn, statusColor, formatRelativeDate } from "@/lib/utils";
import { Episode, Show } from "@/types/database";

interface DashboardStats {
  totalShows: number;
  totalEpisodes: number;
  pendingReview: number;
  publishedThisWeek: number;
}

export default function DashboardPage() {
  const [shows, setShows] = useState<(Show & { episodes: { count: number }[] })[]>([]);
  const [recentEpisodes, setRecentEpisodes] = useState<(Episode & { shows: Show })[]>([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalShows: 0,
    totalEpisodes: 0,
    pendingReview: 0,
    publishedThisWeek: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    try {
      const res = await fetch("/api/shows");
      const showsData = await res.json();
      setShows(showsData);

      setStats({
        totalShows: showsData.length,
        totalEpisodes: showsData.reduce(
          (acc: number, s: { episodes: { count: number }[] }) =>
            acc + (s.episodes?.[0]?.count || 0),
          0
        ),
        pendingReview: 0,
        publishedThisWeek: 0,
      });
    } catch (error) {
      console.error("Failed to load dashboard:", error);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">
            Overview of your podcast content pipeline
          </p>
        </div>
        <Link
          href="/episodes?upload=true"
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Upload className="w-4 h-4" />
          Upload Episode
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: "Shows", value: stats.totalShows, icon: Mic, color: "text-indigo-600 bg-indigo-50" },
          { label: "Episodes", value: stats.totalEpisodes, icon: FileText, color: "text-blue-600 bg-blue-50" },
          { label: "Pending Review", value: stats.pendingReview, icon: Clock, color: "text-yellow-600 bg-yellow-50" },
          { label: "Published This Week", value: stats.publishedThisWeek, icon: CheckCircle, color: "text-green-600 bg-green-50" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white rounded-xl border border-gray-200 p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">{stat.label}</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {stat.value}
                </p>
              </div>
              <div className={cn("p-2.5 rounded-lg", stat.color)}>
                <stat.icon className="w-5 h-5" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Shows List */}
      <div className="bg-white rounded-xl border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Your Shows</h2>
        </div>
        {shows.length === 0 ? (
          <div className="p-12 text-center">
            <Mic className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No shows yet
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Add your first podcast show to get started
            </p>
            <Link
              href="/shows/new"
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700"
            >
              Add Show
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {shows.map((show) => (
              <Link
                key={show.id}
                href={`/shows/${show.slug}`}
                className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center"
                    style={{
                      backgroundColor: show.brand_colors?.primary || "#6366f1",
                    }}
                  >
                    <Mic className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {show.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {show.episodes?.[0]?.count || 0} episodes
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {show.rss_feed_url && (
                    <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                      RSS Active
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
