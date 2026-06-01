"use client";

// CSS-only platform preview renderers
// Mimics the visual appearance of LinkedIn, Twitter/X, and newsletter posts

interface PreviewProps {
  text: string;
  authorName: string;
  authorImage?: string;
}

// ============================================
// LINKEDIN PREVIEW
// ============================================

export function LinkedInPreview({ text, authorName, authorImage }: PreviewProps) {
  const truncated = text.length > 300;
  const displayText = truncated ? text.slice(0, 300) + "..." : text;

  return (
    <div className="max-w-[550px] bg-white rounded-lg border border-gray-200 font-sans">
      {/* Author Header */}
      <div className="flex items-start gap-3 p-4 pb-0">
        <div className="w-12 h-12 rounded-full bg-gray-300 flex-shrink-0 overflow-hidden">
          {authorImage ? (
            <img src={authorImage} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center text-white font-bold text-lg">
              {authorName.charAt(0)}
            </div>
          )}
        </div>
        <div>
          <p className="text-sm font-semibold text-gray-900">{authorName}</p>
          <p className="text-xs text-gray-500">Podcast Host</p>
          <p className="text-xs text-gray-400">1h &middot; 🌐</p>
        </div>
      </div>

      {/* Post Content */}
      <div className="px-4 py-3">
        <p className="text-sm text-gray-900 whitespace-pre-wrap leading-relaxed">
          {displayText}
        </p>
        {truncated && (
          <button className="text-sm text-gray-500 hover:text-blue-600 mt-1">
            ...see more
          </button>
        )}
      </div>

      {/* Engagement Bar */}
      <div className="px-4 py-2 border-t border-gray-100">
        <div className="flex items-center gap-1 text-xs text-gray-500">
          <span className="inline-flex items-center">
            <span className="w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[8px]">
              👍
            </span>
          </span>
          <span>24</span>
          <span className="ml-auto">3 comments &middot; 1 repost</span>
        </div>
      </div>
      <div className="flex items-center justify-around px-4 py-2 border-t border-gray-100 text-xs font-semibold text-gray-500">
        <span>👍 Like</span>
        <span>💬 Comment</span>
        <span>🔄 Repost</span>
        <span>📤 Send</span>
      </div>
    </div>
  );
}

// ============================================
// TWITTER/X PREVIEW
// ============================================

export function TwitterPreview({ text, authorName, authorImage }: PreviewProps) {
  const handle = authorName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const isOverLimit = text.length > 280;

  return (
    <div className="max-w-[550px] bg-white rounded-xl border border-gray-200 font-sans">
      <div className="p-4">
        {/* Author */}
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-gray-300 flex-shrink-0 overflow-hidden">
            {authorImage ? (
              <img src={authorImage} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gray-800 flex items-center justify-center text-white font-bold">
                {authorName.charAt(0)}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold text-gray-900 truncate">
                {authorName}
              </span>
              <span className="text-sm text-gray-500">@{handle} · 1h</span>
            </div>
            <p className="text-[15px] text-gray-900 whitespace-pre-wrap leading-normal mt-1">
              {text}
            </p>
            {isOverLimit && (
              <p className="text-xs text-red-500 mt-2">
                ⚠️ {text.length}/280 characters (over limit)
              </p>
            )}
          </div>
        </div>

        {/* Engagement */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 text-gray-500 text-xs pl-13">
          <span>💬 12</span>
          <span>🔄 5</span>
          <span>❤️ 47</span>
          <span>📊 1.2K</span>
          <span>📤</span>
        </div>
      </div>
    </div>
  );
}

// ============================================
// NEWSLETTER PREVIEW
// ============================================

export function NewsletterPreview({ text }: { text: string }) {
  // First line is subject, rest is body
  const lines = text.split("\n");
  const subject = lines[0] || "Newsletter Subject";
  const body = lines.slice(1).join("\n").trim();

  return (
    <div className="max-w-[600px] bg-white border border-gray-200 rounded-lg overflow-hidden font-sans">
      {/* Email Header */}
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
        <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
          <span className="font-medium text-gray-700">From:</span>
          <span>show@podcast.com</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span className="font-medium text-gray-700">Subject:</span>
          <span className="font-medium text-gray-900">{subject}</span>
        </div>
      </div>

      {/* Email Body */}
      <div className="px-6 py-6">
        <div className="prose prose-sm max-w-none text-gray-800 whitespace-pre-wrap leading-relaxed">
          {body}
        </div>
      </div>

      {/* Footer */}
      <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 text-center">
        <p className="text-xs text-gray-400">
          You received this because you subscribed to this newsletter.
        </p>
      </div>
    </div>
  );
}
