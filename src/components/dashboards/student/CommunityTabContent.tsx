// components/dashboards/student/CommunityTabContent.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { CommunityCard } from "@/components/dashboards/shared/CommunityCard";
import { FeedCard } from "@/components/dashboards/shared/FeedCard";
import { CardHeader } from "@/components/dashboards/shared/CardHeader";
import { apiService, getCommunities, joinCommunity, leaveCommunity } from "@/services/api.services";
import { useToast } from "@/context/ToastContext";
import { Loader2, AlertCircle, RefreshCw, X, ShieldCheck, Lock, Search } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

// Email and Name Formatting Helper (returns name parts for line breaks)
const formatChannelName = (name: string): string[] => {
  if (!name) return [];
  // Check if it's a DM / Private channel with email_email format
  if (name.includes(" _ ")) {
    return name
      .split(" _ ")
      .map((part) => {
        const username = part.split("@")[0];
        return username
          .split(/[._-]/)
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" ");
      });
  }
  // Otherwise, split by dashes/underscores and capitalize
  return [
    name
      .split(/[._-]/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  ];
};

// Description Fallback Helper
const getFallbackDescription = (type: string, name: string) => {
  if (type === "Open" || type === "Public") {
    return `Welcome to the ${name} community. A public space to collaborate, ask questions, share resources, and grow with peers.`;
  }
  return `A private channel for direct communications and close collaboration between members.`;
};

// Icon Fallback Helper
const getFallbackIcon = (name: string, type: string) => {
  const lower = name.toLowerCase();
  if (lower.includes("code") || lower.includes("python") || lower.includes("dsa") || lower.includes("dev")) return "💻";
  if (lower.includes("design") || lower.includes("ux") || lower.includes("ui") || lower.includes("art")) return "🎨";
  if (lower.includes("startup") || lower.includes("founder") || lower.includes("entrepreneur")) return "🚀";
  if (lower.includes("research") || lower.includes("ml") || lower.includes("ai")) return "🧠";
  if (lower.includes("placement") || lower.includes("job") || lower.includes("career")) return "💼";
  if (lower.includes("general")) return "💬";

  if (type === "Private") return "🔒";
  return "🌐";
};

// Feed posts data (Static mockup for context)
// const initialFeedPosts = [
//   {
//     id: "1",
//     author: {
//       name: "Riya S.",
//       initials: "RS",
//       community: "DSA & Competitive Coding"
//     },
//     timestamp: "2h ago",
//     content: "Just cracked my first LeetCode Hard — Binary Search on Answer pattern. Sharing approach 🎉",
//     likes: 48,
//     views: 12
//   },
//   {
//     id: "2",
//     author: {
//       name: "Arjun M.",
//       initials: "AM",
//       community: "Startup Founders India"
//     },
//     timestamp: "5h ago",
//     content: "We just closed our seed round! Key lesson: build with users, not for users.",
//     likes: 124,
//     views: 34
//   },
//   {
//     id: "3",
//     author: {
//       name: "Priya K.",
//       initials: "PK",
//       community: "ML/AI Research Hub"
//     },
//     timestamp: "1d ago",
//     content: "RAG vs fine-tuning for domain-specific tasks — traditional FT still wins in my experiments. Thoughts?",
//     likes: 67,
//     views: 21
//   }
// ];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08
    }
  }
};

const item = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0 }
};

// Skeleton Card component (adjusted - removed members skeleton)
const CommunityCardSkeleton = () => (
  <div className="bg-white rounded-xl border border-slate-200/60 p-5 shadow-sm space-y-4 animate-pulse">
    <div className="flex items-center gap-3">
      <div className="w-12 h-12 rounded-xl bg-slate-200" />
      <div className="space-y-2 flex-1">
        <div className="h-4 bg-slate-200 rounded w-2/3" />
        <div className="h-3 bg-slate-200 rounded w-1/4" />
      </div>
    </div>
    <div className="space-y-2 pt-1">
      <div className="h-3 bg-slate-200 rounded w-full" />
      <div className="h-3 bg-slate-200 rounded w-5/6" />
    </div>
    <div className="h-10 bg-slate-200 rounded-lg w-full pt-1" />
  </div>
);

export default function CommunityTabContent() {
  const router = useRouter();
  const [communities, setCommunities] = useState<any[]>([]);
  const [joinedCommunities, setJoinedCommunities] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const debouncedSearchRef = useRef("");
  const requestIdRef = useRef(0);
  const PAGE_SIZE = 20;

  // Terms and conditions state
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const { showToast } = useToast();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const mapChannel = (channel: any) => {
    const prettyName = [channel.community_name || channel.name];
    const prettyNameStr = prettyName.join(" ");
    return {
      id: channel.name,
      nameParts: prettyName,
      rawName: channel.community_name,
      category: channel.community_type || "Public",
      description: channel.description || getFallbackDescription(channel.community_type, prettyNameStr),
      icon: getFallbackIcon(channel.community_name, channel.community_type),
      owner: channel.owner,
      creation: channel.created_on,
      memberCount: channel.member_count,
      messageCount: 0,
      isMember: channel.is_member === 1,
      action: channel.action
    };
  };

  const fetchChannels = async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const email = typeof window !== "undefined" ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || "") : "";
      const response = await getCommunities({
        user: email,
        page: 1,
        pageSize: PAGE_SIZE,
        search: debouncedSearchRef.current,
      });
      if (requestId !== requestIdRef.current) return;

      const communitiesArray = response.data;
      if (Array.isArray(communitiesArray)) {
        setCommunities(communitiesArray.map(mapChannel));
        setPage(1);
        setTotalPages(response.pagination?.total_pages ?? 1);
        setTotalCount(response.pagination?.total_count ?? communitiesArray.length);
      } else {
        throw new Error("Invalid response format received from server.");
      }
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      console.error("Error fetching channels:", err);
      setError(err?.message || "Failed to load communities. Please try again.");
      showToast(err?.message || "Failed to load communities", "error");
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const loadMoreCommunities = async () => {
    if (isLoadingMore || isLoading || page >= totalPages) return;
    const requestId = requestIdRef.current;
    const nextPage = page + 1;
    setIsLoadingMore(true);
    try {
      const email = typeof window !== "undefined" ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || "") : "";
      const response = await getCommunities({
        user: email,
        page: nextPage,
        pageSize: PAGE_SIZE,
        search: debouncedSearchRef.current,
      });
      if (requestId !== requestIdRef.current) return;
      const mapped = (Array.isArray(response.data) ? response.data : []).map(mapChannel);
      setCommunities((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...mapped.filter((c) => !seen.has(c.id))];
      });
      setPage(nextPage);
      setTotalPages(response.pagination?.total_pages ?? totalPages);
      setTotalCount(response.pagination?.total_count ?? totalCount);
    } catch (err: any) {
      showToast(err?.message || "Failed to load more communities", "error");
    } finally {
      setIsLoadingMore(false);
    }
  };

  useEffect(() => {
    debouncedSearchRef.current = debouncedSearch;
    fetchChannels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const handleJoinCommunity = async (communityId: string) => {
    const community = communities.find(c => c.id === communityId);

    if (community?.action === 'pending' || community?.action === 'Pending' || community?.status === 'Pending') {
      showToast("Your request to join this community is pending owner approval.", "info");
      return;
    }

    if (community?.action === 'leave' || joinedCommunities.includes(communityId) || community?.isMember) {
      router.push(`/student/community/${communityId}`);
      return;
    }

    // Open Terms modal instead of directly joining
    setSelectedCommunityId(communityId);
    setTermsAccepted(false);
    setShowTermsModal(true);
  };

  const confirmJoinCommunity = async () => {
    if (!selectedCommunityId || !termsAccepted) return;

    const email = typeof window !== "undefined" ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || "") : "";
    setIsJoining(true);

    try {
      const targetCommunity = communities.find(c => c.id === selectedCommunityId);
      const isPrivate = targetCommunity?.category === "Private";

      // Join
      const response = await joinCommunity({
        community: selectedCommunityId,
        student: email
      });

      const resMessageObj = response?.message;
      const resSuccess = resMessageObj?.success ?? response?.success;
      const responseText = typeof resMessageObj?.message === "string"
        ? resMessageObj.message
        : (typeof resMessageObj === "string" ? resMessageObj : "");

      // Handle explicit pending response
      if (resSuccess === false || responseText.toLowerCase().includes("already pending")) {
        if (responseText.toLowerCase().includes("already pending")) {
          showToast(responseText || "Membership request is already pending owner approval.", "info");
          setCommunities((prev) =>
            prev.map((c) => (c.id === selectedCommunityId ? { ...c, action: "pending" } : c))
          );
          setShowTermsModal(false);
          fetchChannels();
          return;
        }
        throw new Error(responseText || "Failed to join community");
      }

      if (resSuccess || response?.message === "Success" || response?.data) {
        if (isPrivate) {
          showToast("Join request sent! Pending owner approval.", "info");
          setCommunities((prev) =>
            prev.map((c) => (c.id === selectedCommunityId ? { ...c, action: "pending" } : c))
          );
        } else {
          setJoinedCommunities((prev) => [...prev, selectedCommunityId]);
          showToast("Successfully joined!", "success");
        }
        setShowTermsModal(false);
        fetchChannels(); // Refresh the list
      } else {
        throw new Error(responseText || "Failed to join community");
      }
    } catch (err: any) {
      console.error(err);
      const errMsg = err?.response?.data?.message?.message || err?.response?.data?.message || err?.message || "Operation failed";
      const errMsgStr = typeof errMsg === "string" ? errMsg : "Operation failed";

      if (errMsgStr.toLowerCase().includes("already pending")) {
        showToast(errMsgStr, "info");
        setCommunities((prev) =>
          prev.map((c) => (c.id === selectedCommunityId ? { ...c, action: "pending" } : c))
        );
        setShowTermsModal(false);
      } else {
        showToast(errMsgStr, "error");
      }
    } finally {
      setIsJoining(false);
    }
  };

  const handleLike = (postId: string) => { };

  const handleShare = (postId: string) => { };

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-8 max-w-7xl mx-auto px-4 py-2"
    >
      {/* Header */}
      <motion.div variants={item} className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Student Communities</h1>
          <p className="text-slate-500 mt-1">Join peer groups, share knowledge, and grow together</p>
        </div>
        {error && (
          <button
            onClick={fetchChannels}
            className="flex items-center gap-2 px-4 py-2 border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-600 text-sm font-semibold rounded-lg transition-all active:scale-[0.98]"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        )}
      </motion.div>

      {/* Communities Grid */}
      <motion.div variants={item}>
        <CardHeader
          title="Popular Communities"
          icon={<span className="text-xl">🌟</span>}
          action={{ label: "Browse All" }}
          border={false}
          className="pb-2"
        />

        <div className="relative mt-2 mb-3">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search communities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
          {(searchQuery.trim() !== debouncedSearch || (isLoading && communities.length > 0)) && (
            <Loader2 className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
          )}
        </div>

        {!isLoading && totalCount > 0 && (
          <p className="text-xs text-slate-500 mb-3">
            Showing {communities.length} of {totalCount} {totalCount === 1 ? "community" : "communities"}
            {debouncedSearch && <> matching &ldquo;{debouncedSearch}&rdquo;</>}
          </p>
        )}

        {isLoading && communities.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
            <CommunityCardSkeleton />
            <CommunityCardSkeleton />
            <CommunityCardSkeleton />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center p-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 mt-4 text-center">
            <AlertCircle className="w-10 h-10 text-red-500 mb-3 animate-pulse" />
            <h3 className="font-semibold text-slate-800 text-lg">Unable to load communities</h3>
            <p className="text-slate-500 text-sm mt-1 max-w-md">{error}</p>
            <button
              onClick={fetchChannels}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm rounded-lg shadow-sm hover:shadow transition-all active:scale-[0.97]"
            >
              <RefreshCw className="w-4 h-4 animate-spin-slow" />
              Try Again
            </button>
          </div>
        ) : communities.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 mt-4 text-center">
            <span className="text-4xl mb-2">🏘️</span>
            <h3 className="font-semibold text-slate-800 text-lg">
              {debouncedSearch ? "No communities match your search" : "No communities found"}
            </h3>
            <p className="text-slate-500 text-sm mt-1">
              {debouncedSearch ? "Try adjusting your search terms." : "There are no channels available at the moment."}
            </p>
            {debouncedSearch && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-4 px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-4">
              {communities.map((community) => (
                <CommunityCard
                  key={community.id}
                  community={community}
                  isJoined={joinedCommunities.includes(community.id) || community.isMember || community.action === 'leave'}
                  action={community.action}
                  onJoin={handleJoinCommunity}
                />
              ))}
            </div>
            {page < totalPages && (
              <div className="flex justify-center pt-5">
                <button
                  type="button"
                  onClick={loadMoreCommunities}
                  disabled={isLoadingMore || isLoading}
                  className="px-6 py-2.5 rounded-xl font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    "Load More"
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Community Feed Section */}
      {/* <motion.div variants={item} className="mt-8">
        <CardHeader
          title="Community Feed"
          icon={<span className="text-xl">📰</span>}
          action={{ label: "View All" }}
          border={false}
          className="pb-2"
        />
        <div className="grid grid-cols-1 gap-4 mt-4">
          {initialFeedPosts.map((post) => (
            <FeedCard
              key={post.id}
              post={post}
              onLike={handleLike}
              onShare={handleShare}
            />
          ))}
        </div>
      </motion.div> */}

      {/* Terms & Conditions Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showTermsModal && (() => {
            const selectedCommunity = communities.find((c) => c.id === selectedCommunityId);
            const isSelectedPrivate = selectedCommunity?.category === "Private";

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
                onClick={() => !isJoining && setShowTermsModal(false)}
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0, y: 20 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.95, opacity: 0, y: 20 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col"
                >
                  {/* Header */}
                  <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 ${isSelectedPrivate ? "bg-purple-600" : "bg-blue-600"} rounded-xl flex items-center justify-center shadow-md`}>
                        {isSelectedPrivate ? <Lock className="w-5 h-5 text-white" /> : <ShieldCheck className="w-5 h-5 text-white" />}
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-slate-800">
                          {isSelectedPrivate ? "Request to Join Private Space" : "Community Guidelines"}
                        </h2>
                        <p className="text-xs text-slate-500 font-medium">
                          {isSelectedPrivate ? "Requires owner approval to access" : "Please read before joining"}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => !isJoining && setShowTermsModal(false)}
                      className="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-all shadow-sm"
                      disabled={isJoining}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Terms Content */}
                  <div className="p-6 max-h-[400px] overflow-y-auto custom-scrollbar text-sm text-slate-600 space-y-4">
                    {isSelectedPrivate && (
                      <div className="bg-purple-50 border border-purple-200/70 rounded-xl p-3.5 text-xs text-purple-900 flex items-start gap-2.5 shadow-sm">
                        <Lock className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-bold mb-0.5">Private Community Approval</strong>
                          This is a private community. Submitting this request will send your profile for approval to the community owner.
                        </div>
                      </div>
                    )}

                    <p>Welcome to our community! To ensure a safe, collaborative, and professional environment, we ask all members to adhere to the following guidelines:</p>
                    <ul className="list-disc pl-5 space-y-2">
                      <li><strong>Respect Everyone:</strong> Treat all members with respect. Harassment, discrimination, or abusive language will not be tolerated.</li>
                      <li><strong>No Spam or Self-Promotion:</strong> Keep discussions relevant to the community topic. Do not post spam or unsolicited promotional material.</li>
                      <li><strong>Protect Privacy:</strong> Do not share personal information of others or sensitive data without explicit permission.</li>
                      <li><strong>Constructive Feedback:</strong> When reviewing others' work or answering questions, be constructive, helpful, and kind.</li>
                      <li><strong>Compliance:</strong> By joining this community, you agree to comply with StrideNex's overarching Terms of Use and Privacy Policy.</li>
                    </ul>
                    <p>Failure to follow these rules may result in temporary suspension or permanent removal from the community.</p>
                  </div>

                  {/* Footer */}
                  <div className="p-5 border-t border-slate-100 bg-slate-50/50 space-y-4">
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id="community-terms"
                        checked={termsAccepted}
                        onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
                        disabled={isJoining}
                        className="mt-0.5"
                      />
                      <label htmlFor="community-terms" className="text-sm text-slate-700 leading-snug cursor-pointer font-medium">
                        I have read and agree to follow the community guidelines and terms of use.
                      </label>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        onClick={() => setShowTermsModal(false)}
                        disabled={isJoining}
                        className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={confirmJoinCommunity}
                        disabled={!termsAccepted || isJoining}
                        className={`px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${isSelectedPrivate ? "bg-purple-600 hover:bg-purple-700 shadow-purple-600/20" : "bg-blue-600 hover:bg-blue-700 shadow-blue-600/20"
                          }`}
                      >
                        {isJoining ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {isSelectedPrivate ? "Sending Request..." : "Joining..."}
                          </>
                        ) : (
                          isSelectedPrivate ? "Accept & Request to Join" : "Accept & Join"
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>,
        document.body
      )}
    </motion.div>
  );
}