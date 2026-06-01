"use client";

import { useState } from "react";
import { Bell, Link2, Palette, User, Save, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { name: "Profile", icon: User },
  { name: "Notifications", icon: Bell },
  { name: "Connections", icon: Link2 },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("Profile");
  const [saving, setSaving] = useState(false);

  // Notification preferences
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [phone, setPhone] = useState("");
  const [notifyOn, setNotifyOn] = useState({
    generated: true,
    approved: false,
    published: true,
    failed: true,
  });

  async function saveSettings() {
    setSaving(true);
    // Save to API
    setTimeout(() => setSaving(false), 1000);
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Settings</h1>
      <p className="text-sm text-gray-500 mb-8">
        Manage your account and notification preferences
      </p>

      <div className="flex gap-8">
        {/* Sidebar */}
        <nav className="w-48 flex-shrink-0">
          <div className="space-y-1">
            {TABS.map((tab) => (
              <button
                key={tab.name}
                onClick={() => setActiveTab(tab.name)}
                className={cn(
                  "flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  activeTab === tab.name
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-gray-600 hover:bg-gray-50"
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.name}
              </button>
            ))}
          </div>
        </nav>

        {/* Content */}
        <div className="flex-1">
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            {activeTab === "Profile" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  Profile
                </h2>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    placeholder="you@example.com"
                  />
                </div>
              </div>
            )}

            {activeTab === "Notifications" && (
              <div className="space-y-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  Notification Preferences
                </h2>

                {/* Channels */}
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-3">
                    Notification Channels
                  </h3>
                  <div className="space-y-3">
                    <label className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          SMS Notifications
                        </p>
                        <p className="text-xs text-gray-500">
                          Get text messages for important events
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={smsEnabled}
                        onChange={(e) => setSmsEnabled(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                    </label>
                    {smsEnabled && (
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 (555) 123-4567"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                      />
                    )}
                    <label className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          Email Notifications
                        </p>
                        <p className="text-xs text-gray-500">
                          Get email summaries of pipeline events
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={emailEnabled}
                        onChange={(e) => setEmailEnabled(e.target.checked)}
                        className="rounded text-indigo-600"
                      />
                    </label>
                  </div>
                </div>

                {/* Events */}
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-3">
                    Notify Me When
                  </h3>
                  <div className="space-y-2">
                    {[
                      { key: "generated", label: "Content is generated and ready for review" },
                      { key: "approved", label: "Content is approved" },
                      { key: "published", label: "Content is published" },
                      { key: "failed", label: "Publishing fails" },
                    ].map((event) => (
                      <label
                        key={event.key}
                        className="flex items-center gap-3 p-2"
                      >
                        <input
                          type="checkbox"
                          checked={notifyOn[event.key as keyof typeof notifyOn]}
                          onChange={(e) =>
                            setNotifyOn({
                              ...notifyOn,
                              [event.key]: e.target.checked,
                            })
                          }
                          className="rounded text-indigo-600"
                        />
                        <span className="text-sm text-gray-700">
                          {event.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "Connections" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  Connected Accounts
                </h2>
                {[
                  { name: "LinkedIn", connected: false },
                  { name: "X / Twitter", connected: false },
                  { name: "Beehiiv", connected: false },
                  { name: "ConvertKit", connected: false },
                ].map((account) => (
                  <div
                    key={account.name}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">
                        {account.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {account.connected ? "Connected" : "Not connected"}
                      </p>
                    </div>
                    <button
                      className={cn(
                        "px-3 py-1.5 text-sm font-medium rounded-lg",
                        account.connected
                          ? "text-red-600 bg-red-50 hover:bg-red-100"
                          : "text-indigo-600 bg-indigo-50 hover:bg-indigo-100"
                      )}
                    >
                      {account.connected ? "Disconnect" : "Connect"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Save Button */}
            <div className="flex justify-end mt-6 pt-4 border-t border-gray-200">
              <button
                onClick={saveSettings}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
