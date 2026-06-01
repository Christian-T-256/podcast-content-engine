import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatRelativeDate(date: string): string {
  const now = new Date();
  const d = new Date(date);
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function contentTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    linkedin_post: "LinkedIn Post",
    linkedin_carousel: "LinkedIn Carousel",
    tweet: "Tweet",
    thread: "Thread",
    newsletter: "Newsletter",
    show_notes: "Show Notes",
    youtube_description: "YouTube Description",
    clip_description: "Clip Description",
    blog_post: "Blog Post",
  };
  return labels[type] || type;
}

export function statusColor(status: string): string {
  const colors: Record<string, string> = {
    draft: "bg-gray-100 text-gray-700",
    approved: "bg-blue-100 text-blue-700",
    scheduled: "bg-purple-100 text-purple-700",
    published: "bg-green-100 text-green-700",
    failed: "bg-red-100 text-red-700",
    ingested: "bg-gray-100 text-gray-700",
    processing: "bg-yellow-100 text-yellow-700",
    transcribing: "bg-yellow-100 text-yellow-700",
    extracting: "bg-orange-100 text-orange-700",
    generating: "bg-blue-100 text-blue-700",
    generated: "bg-green-100 text-green-700",
  };
  return colors[status] || "bg-gray-100 text-gray-700";
}

export function platformIcon(type: string): string {
  if (type.startsWith("linkedin")) return "linkedin";
  if (type === "tweet" || type === "thread") return "twitter";
  if (type === "newsletter") return "mail";
  if (type === "blog_post") return "file-text";
  if (type === "show_notes") return "list";
  if (type === "youtube_description") return "youtube";
  if (type === "clip_description") return "scissors";
  return "file";
}
