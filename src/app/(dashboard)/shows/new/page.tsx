"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Mic, Rss, Edit3, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { VoiceProfile } from "@/types/database";

const STEPS = [
  { name: "Show Info", description: "Basic show details" },
  { name: "RSS Feed", description: "Auto-detect episodes" },
  { name: "Voice Profile", description: "Match your writing style" },
  { name: "Connections", description: "Publishing accounts" },
];

export default function NewShowPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  // Step 1: Show Info
  const [showName, setShowName] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#6366f1");

  // Step 2: RSS
  const [rssFeedUrl, setRssFeedUrl] = useState("");
  const [rssValid, setRssValid] = useState<boolean | null>(null);

  // Step 3: Voice Profile
  const [toneDescriptors, setToneDescriptors] = useState("");
  const [examplePosts, setExamplePosts] = useState<string[]>([""]);
  const [wordsToUse, setWordsToUse] = useState("");
  const [wordsToAvoid, setWordsToAvoid] = useState("");

  async function validateRss() {
    if (!rssFeedUrl) return;
    try {
      // Simple validation: try to fetch the feed
      const res = await fetch(`/api/rss/validate?url=${encodeURIComponent(rssFeedUrl)}`);
      setRssValid(res.ok);
    } catch {
      setRssValid(false);
    }
  }

  async function createShow() {
    setSaving(true);
    try {
      const voiceProfile: VoiceProfile = {
        tone_descriptors: toneDescriptors.split(",").map((s) => s.trim()).filter(Boolean),
        example_posts: examplePosts.filter(Boolean),
        words_to_use: wordsToUse.split(",").map((s) => s.trim()).filter(Boolean),
        words_to_avoid: wordsToAvoid.split(",").map((s) => s.trim()).filter(Boolean),
        formatting_preferences: {},
      };

      const res = await fetch("/api/shows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: showName,
          rssFeedUrl: rssFeedUrl || null,
          ownerId: "placeholder", // Will come from auth session
        }),
      });

      if (!res.ok) throw new Error("Failed to create show");
      const show = await res.json();

      // Update voice profile
      await fetch(`/api/shows/${show.id}/voice-profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(voiceProfile),
      });

      router.push("/");
    } catch (error) {
      console.error("Failed to create show:", error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <button
        onClick={() => router.back()}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-6"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <h1 className="text-2xl font-bold text-gray-900 mb-2">Add New Show</h1>
      <p className="text-sm text-gray-500 mb-8">
        Set up your podcast for automated content generation
      </p>

      {/* Step Indicator */}
      <div className="flex items-center gap-3 mb-8">
        {STEPS.map((s, i) => (
          <div key={s.name} className="flex items-center gap-2">
            <div
              className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium",
                i < step
                  ? "bg-green-100 text-green-700"
                  : i === step
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-100 text-gray-400"
              )}
            >
              {i < step ? <Check className="w-4 h-4" /> : i + 1}
            </div>
            <span
              className={cn(
                "text-sm hidden sm:block",
                i === step ? "text-gray-900 font-medium" : "text-gray-400"
              )}
            >
              {s.name}
            </span>
            {i < STEPS.length - 1 && (
              <div className="w-8 h-px bg-gray-200 hidden sm:block" />
            )}
          </div>
        ))}
      </div>

      {/* Step Content */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        {step === 0 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Show Name
              </label>
              <input
                type="text"
                value={showName}
                onChange={(e) => setShowName(e.target.value)}
                placeholder="e.g., The Marketing Show"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Brand Color
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-10 h-10 rounded cursor-pointer"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-32 border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                RSS Feed URL <span className="text-gray-400">(optional)</span>
              </label>
              <p className="text-xs text-gray-500 mb-2">
                We'll automatically detect and process new episodes from your RSS feed.
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={rssFeedUrl}
                  onChange={(e) => {
                    setRssFeedUrl(e.target.value);
                    setRssValid(null);
                  }}
                  placeholder="https://feeds.podcast.com/your-show"
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
                <button
                  onClick={validateRss}
                  disabled={!rssFeedUrl}
                  className="px-4 py-2 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 disabled:opacity-50"
                >
                  Validate
                </button>
              </div>
              {rssValid === true && (
                <p className="text-sm text-green-600 mt-2">
                  <Check className="w-4 h-4 inline" /> RSS feed is valid
                </p>
              )}
              {rssValid === false && (
                <p className="text-sm text-red-600 mt-2">
                  Could not validate RSS feed. Check the URL.
                </p>
              )}
            </div>
            <p className="text-xs text-gray-400">
              You can also upload episodes manually without an RSS feed.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tone Descriptors
              </label>
              <p className="text-xs text-gray-500 mb-2">
                How would you describe your writing voice? (comma-separated)
              </p>
              <input
                type="text"
                value={toneDescriptors}
                onChange={(e) => setToneDescriptors(e.target.value)}
                placeholder="e.g., direct, conversational, uses sports metaphors, slightly irreverent"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Example Posts
              </label>
              <p className="text-xs text-gray-500 mb-2">
                Paste 3-5 posts you've written that represent your style
              </p>
              {examplePosts.map((post, i) => (
                <textarea
                  key={i}
                  value={post}
                  onChange={(e) => {
                    const updated = [...examplePosts];
                    updated[i] = e.target.value;
                    setExamplePosts(updated);
                  }}
                  placeholder={`Example post ${i + 1}...`}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm min-h-[100px] mb-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              ))}
              <button
                onClick={() => setExamplePosts([...examplePosts, ""])}
                className="text-sm text-indigo-600 hover:text-indigo-700"
              >
                + Add another example
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Words to Use
                </label>
                <input
                  type="text"
                  value={wordsToUse}
                  onChange={(e) => setWordsToUse(e.target.value)}
                  placeholder="Comma-separated"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Words to Avoid
                </label>
                <input
                  type="text"
                  value={wordsToAvoid}
                  onChange={(e) => setWordsToAvoid(e.target.value)}
                  placeholder="Comma-separated"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600 mb-4">
              Connect your social accounts for auto-publishing. You can also set
              these up later in Settings.
            </p>

            {[
              { name: "LinkedIn", icon: "🔗", status: "Not connected" },
              { name: "X / Twitter", icon: "����", status: "Not connected" },
              { name: "Newsletter (Beehiiv/ConvertKit)", icon: "📧", status: "Not connected" },
            ].map((account) => (
              <div
                key={account.name}
                className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{account.icon}</span>
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {account.name}
                    </p>
                    <p className="text-xs text-gray-500">{account.status}</p>
                  </div>
                </div>
                <button className="px-3 py-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100">
                  Connect
                </button>
              </div>
            ))}

            <p className="text-xs text-gray-400 mt-4">
              You can skip this step and connect accounts later. Content will
              still be generated and available for copy-paste.
            </p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between mt-6">
        <button
          onClick={() => setStep(Math.max(0, step - 1))}
          disabled={step === 0}
          className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>
        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep(step + 1)}
            disabled={step === 0 && !showName}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            Next <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={createShow}
            disabled={saving || !showName}
            className="inline-flex items-center gap-2 px-6 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            Create Show
          </button>
        )}
      </div>
    </div>
  );
}
