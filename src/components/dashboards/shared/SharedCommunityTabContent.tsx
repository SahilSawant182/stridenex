"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Users, Plus, Loader2, X, Search, Globe, Lock, ShieldCheck, Trash2, AlertCircle } from "lucide-react";
import { createCommunity, getCommunities, getCommunity, deleteCommunity, extractReadableMessage } from "@/services/api.services";
import SharedCommunityDiscussionView from "./SharedCommunityDiscussionView";
import DeleteCommunityConfirmModal from "./DeleteCommunityConfirmModal";
import { useToast } from "@/context/ToastContext";
import { Checkbox } from "@/components/ui/checkbox";

interface SharedCommunityTabContentProps {
  userType: "mentor" | "college" | "industry";
}

interface Community {
  name: string;
  community_name: string;
  description: string;
  community_type: string;
  user_type: string;
  community_owner: string;
  owner?: string;
  member_count?: number;
  creation?: string;
}

export default function SharedCommunityTabContent({ userType }: SharedCommunityTabContentProps) {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Latest search term, readable from async handlers without stale closures.
  const debouncedSearchRef = useRef("");
  // Increments per page-1 fetch so out-of-order responses are discarded.
  const requestIdRef = useRef(0);
  
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
  const [communityDetails, setCommunityDetails] = useState<any | null>(null);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const { showToast } = useToast();

  const [formData, setFormData] = useState({
    community_name: "",
    description: "",
    community_type: "Public",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [communityToDelete, setCommunityToDelete] = useState<Community | null>(null);
  const [isDeletingCommunity, setIsDeletingCommunity] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const getUserEmail = () =>
    typeof window !== "undefined"
      ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || localStorage.getItem("email") || localStorage.getItem("user") || "")
      : "";

  const capitalizedUserType = userType.charAt(0).toUpperCase() + userType.slice(1);

  const PAGE_SIZE = 20;

  /** Load page 1 for the current search, replacing the list. */
  const fetchCommunities = async () => {
    const requestId = ++requestIdRef.current;
    const search = debouncedSearchRef.current;
    setIsLoading(true);
    try {
      const { data, pagination } = await getCommunities({
        user: getUserEmail(),
        userType: capitalizedUserType,
        page: 1,
        pageSize: PAGE_SIZE,
        search,
      });
      if (requestId !== requestIdRef.current) return;
      setCommunities(data);
      setPage(1);
      setTotalPages(pagination.total_pages);
      setTotalCount(pagination.total_count);
    } catch (error: any) {
      if (requestId !== requestIdRef.current) return;
      showToast(error.message || "Failed to load communities", "error");
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    debouncedSearchRef.current = debouncedSearch;
    fetchCommunities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userType, debouncedSearch]);

  /** Append the next page for the current search. */
  const loadMoreCommunities = async () => {
    if (isLoadingMore || isLoading || page >= totalPages) return;
    const requestId = requestIdRef.current;
    const nextPage = page + 1;
    setIsLoadingMore(true);
    try {
      const { data, pagination } = await getCommunities({
        user: getUserEmail(),
        userType: capitalizedUserType,
        page: nextPage,
        pageSize: PAGE_SIZE,
        search: debouncedSearchRef.current,
      });
      // A newer page-1 fetch (search change / refresh) replaced the list meanwhile.
      if (requestId !== requestIdRef.current) return;
      setCommunities((prev) => {
        const seen = new Set(prev.map((c) => c.name));
        return [...prev, ...data.filter((c: Community) => !seen.has(c.name))];
      });
      setPage(nextPage);
      setTotalPages(pagination.total_pages);
      setTotalCount(pagination.total_count);
    } catch (error: any) {
      showToast(error.message || "Failed to load more communities", "error");
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setCreateError(null);
    try {
      const email = typeof window !== "undefined" ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || "") : "";
      const response = await createCommunity({
        ...formData,
        user_type: capitalizedUserType,
        community_owner: email,
      });
      if (response?.success === false) {
        throw new Error(extractReadableMessage(response) || "Failed to create community");
      }
      const successMsg = "Community created successfully!";
      showToast(successMsg, "success");
      setIsModalOpen(false);
      setFormData({ community_name: "", description: "", community_type: "Public" });
      setTermsAccepted(false);
      fetchCommunities();
    } catch (error: any) {
      // Keep the modal open with the form intact so the user can fix the name and retry.
      const raw = extractReadableMessage(error?.message) || "Failed to create community";
      const msg = /already exists/i.test(raw) || error?.status === 409
        ? "A community with this name already exists. Please choose a different name."
        : raw;
      setCreateError(msg);
      showToast(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const fetchCommunityDetails = async (communityName: string, fallbackCommunity?: any) => {
    try {
      const response = await getCommunity({ community: communityName });
      if (response && (response.message?.data || response.data?.data)) {
        const data = response.message?.data || response.data?.data;
        setCommunityDetails({
          ...data,
          id: data.name,
          name: data.community_name,
          category: data.community_type,
          description: data.description,
          community_owner: data.community_owner || data.owner || fallbackCommunity?.community_owner || fallbackCommunity?.owner,
          owner: data.owner || data.community_owner || fallbackCommunity?.owner || fallbackCommunity?.community_owner,
        });
      } else if (fallbackCommunity) {
        setCommunityDetails({
          ...fallbackCommunity,
          id: fallbackCommunity.name,
          name: fallbackCommunity.community_name,
          category: fallbackCommunity.community_type,
          description: fallbackCommunity.description,
          community_owner: fallbackCommunity.community_owner || fallbackCommunity.owner,
          owner: fallbackCommunity.owner || fallbackCommunity.community_owner,
        });
      }
    } catch (error: any) {
      showToast(error.message || "Failed to fetch community details", "error");
      if (fallbackCommunity) {
        setCommunityDetails({
          ...fallbackCommunity,
          id: fallbackCommunity.name,
          name: fallbackCommunity.community_name,
          category: fallbackCommunity.community_type,
          description: fallbackCommunity.description,
          community_owner: fallbackCommunity.community_owner || fallbackCommunity.owner,
          owner: fallbackCommunity.owner || fallbackCommunity.community_owner,
        });
      }
    }
  };

  const handleCommunityClick = async (community: Community) => {
    setSelectedCommunityId(community.name);
    setIsFetchingDetails(true);
    await fetchCommunityDetails(community.name, community);
    setIsFetchingDetails(false);
  };


  const currentUserEmail = (typeof window !== "undefined"
    ? (localStorage.getItem("currentUser") || localStorage.getItem("userEmail") || localStorage.getItem("email") || localStorage.getItem("user") || "")
    : "").trim().toLowerCase();
  const currentUserPrefix = currentUserEmail.includes("@") ? currentUserEmail.split("@")[0] : currentUserEmail;

  const isMyCommunity = (c: any) => {
    if (!currentUserEmail) return false;
    const owner = (c.community_owner || c.owner || "").trim().toLowerCase();
    if (!owner) return false;
    if (owner === currentUserEmail) return true;
    const ownerPrefix = owner.includes("@") ? owner.split("@")[0] : owner;
    return Boolean(currentUserPrefix && ownerPrefix && currentUserPrefix === ownerPrefix);
  };

  // Strict ownership check used to gate destructive actions (delete).
  const isCommunityOwner = (c: any) => {
    if (!currentUserEmail || !c) return false;
    const owner = (c.community_owner || c.owner || "").trim().toLowerCase();
    return Boolean(owner) && owner === currentUserEmail;
  };

  const handleConfirmDeleteCommunity = async () => {
    if (!communityToDelete) return;
    setIsDeletingCommunity(true);
    try {
      const res = await deleteCommunity(communityToDelete.name);
      showToast(typeof res?.message === "string" ? res.message : "Community deleted successfully", "success");
      setCommunityToDelete(null);
      if (selectedCommunityId === communityToDelete.name) {
        setSelectedCommunityId(null);
        setCommunityDetails(null);
      }
      fetchCommunities();
    } catch (error: any) {
      const errMsg = error?.response?.data?.message?.message || error?.response?.data?.message || error?.message || "Failed to delete community";
      showToast(typeof errMsg === "string" ? errMsg : "Failed to delete community", "error");
    } finally {
      setIsDeletingCommunity(false);
    }
  };

  const hasMore = page < totalPages && communities.length > 0;
  const isSearchPending = searchQuery.trim() !== debouncedSearch;

  if (selectedCommunityId && communityDetails) {
    return (
      <div className="fixed inset-0 z-[100] w-full h-full bg-slate-50 text-slate-800 overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
        <div className="p-0 min-h-screen">
          <SharedCommunityDiscussionView 
            community={communityDetails} 
            onBack={() => {
              setSelectedCommunityId(null);
              setCommunityDetails(null);
              fetchCommunities();
            }} 
            onRefresh={() => {
              fetchCommunityDetails(selectedCommunityId);
              fetchCommunities();
            }}
            onDeleted={() => {
              setSelectedCommunityId(null);
              setCommunityDetails(null);
              fetchCommunities();
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Communities</h1>
          <p className="text-sm text-slate-500 mt-1">
            Connect, share, and collaborate with your peers.
          </p>
        </div>
        <button
          onClick={() => {
            setTermsAccepted(false);
            setCreateError(null);
            setIsModalOpen(true);
          }}
          className="bg-accent hover:bg-accent-hover text-white px-5 py-2.5 rounded-xl font-semibold transition-all duration-300 flex items-center gap-2 shadow-sm shadow-accent/20"
        >
          <Plus className="w-5 h-5" />
          Create Community
        </button>
      </div>

      <div className="relative">
        <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Search communities..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-11 pr-11 py-3 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
        />
        {(isSearchPending || (isLoading && communities.length > 0)) && (
          <Loader2 className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>

      {!isLoading && totalCount > 0 && (
        <p className="text-xs text-slate-500 -mt-2">
          Showing {communities.length} of {totalCount} {totalCount === 1 ? "community" : "communities"}
          {debouncedSearch && <> matching &ldquo;{debouncedSearch}&rdquo;</>}
        </p>
      )}

      {isLoading && communities.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-accent" />
          <p className="text-slate-500 mt-4 font-medium">Loading communities...</p>
        </div>
      ) : communities.length > 0 ? (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {communities.map((community, index) => (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (index % PAGE_SIZE) * 0.05 }}
              key={community.name || index}
              onClick={() => handleCommunityClick(community)}
              className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm hover:shadow-md transition-shadow group cursor-pointer relative"
            >
              {isFetchingDetails && selectedCommunityId === community.name && (
                <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] rounded-2xl flex items-center justify-center z-10">
                  <Loader2 className="w-8 h-8 animate-spin text-accent" />
                </div>
              )}
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent group-hover:scale-110 transition-transform">
                  {community.community_type === "Private" ? <Lock className="w-6 h-6" /> : <Globe className="w-6 h-6" />}
                </div>
                <div className="flex items-center gap-1.5">
                  {isMyCommunity(community) && (
                    <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold rounded-full flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Owner
                    </span>
                  )}
                  <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-semibold rounded-full">
                    {community.community_type || "Public"}
                  </span>
                  {isCommunityOwner(community) && (
                    <button
                      type="button"
                      title="Delete Community"
                      aria-label="Delete Community"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCommunityToDelete(community);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <h3 className="font-bold text-slate-800 text-lg mb-2 line-clamp-1">{community.community_name}</h3>
              <p className="text-slate-500 text-sm line-clamp-2 mb-4 h-10">
                {community.description || "No description provided."}
              </p>
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  <span>
                    {community.member_count !== undefined ? community.member_count : 0}{" "}
                    {community.member_count === 1 ? "member" : "members"}
                  </span>
                </div>
                {Boolean(community.community_owner || (community as any).owner) && (
                  <span className="text-slate-400 font-medium truncate max-w-[140px]">
                    by {((community.community_owner || (community as any).owner) as string).split("@")[0]}
                  </span>
                )}
              </div>
            </motion.div>
          ))}
        </div>
        {hasMore && (
          <div className="flex justify-center pt-2">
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
      ) : (
        <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200 px-6">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-800 mb-2">
            {debouncedSearch ? "No communities match your search" : "No communities yet"}
          </h3>
          <p className="text-slate-500 max-w-sm mx-auto mb-6">
            {debouncedSearch ? "Try adjusting your search terms." : "You haven't created or joined any communities yet."}
          </p>
          {debouncedSearch ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="px-5 py-2.5 rounded-xl font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Clear Search
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Create Community
            </button>
          )}
        </div>
      )}

      <DeleteCommunityConfirmModal
        isOpen={Boolean(communityToDelete)}
        communityName={communityToDelete?.community_name}
        isDeleting={isDeletingCommunity}
        onCancel={() => !isDeletingCommunity && setCommunityToDelete(null)}
        onConfirm={handleConfirmDeleteCommunity}
      />

      {/* Create Modal */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {isModalOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
              <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => !isSubmitting && setIsModalOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg rounded-2xl shadow-xl relative z-[101] overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-5 border-b border-slate-100">
                <h2 className="text-lg font-bold text-slate-800">Create Community</h2>
                <button
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto">
                <form id="create-community-form" onSubmit={handleCreateCommunity} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Community Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.community_name}
                      onChange={(e) => {
                        setFormData({ ...formData, community_name: e.target.value });
                        if (createError) setCreateError(null);
                      }}
                      placeholder="e.g. React Developers"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:bg-white transition-all"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Description *</label>
                    <textarea
                      required
                      rows={3}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="What is this community about?"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:bg-white transition-all resize-none"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Privacy Type</label>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, community_type: "Public" })}
                        className={`flex-1 py-3 px-4 rounded-xl border flex items-center justify-center gap-2 transition-all ${
                          formData.community_type === "Public" 
                            ? "bg-accent/10 border-accent text-accent" 
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Globe className="w-4 h-4" />
                        <span className="font-semibold text-sm">Public</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, community_type: "Private" })}
                        className={`flex-1 py-3 px-4 rounded-xl border flex items-center justify-center gap-2 transition-all ${
                          formData.community_type === "Private" 
                            ? "bg-accent/10 border-accent text-accent" 
                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Lock className="w-4 h-4" />
                        <span className="font-semibold text-sm">Private</span>
                      </button>
                    </div>
                  </div>

                  {/* Creator Guidelines */}
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="flex items-center gap-2 mb-2">
                      <ShieldCheck className="w-4 h-4 text-accent" />
                      <label className="block text-sm font-bold text-slate-700">Creator Guidelines</label>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs text-slate-600 space-y-2 mb-4 h-32 overflow-y-auto custom-scrollbar">
                      <p>As a community creator, you are responsible for maintaining a positive and professional environment. By creating this community, you agree to:</p>
                      <ul className="list-disc pl-4 space-y-1">
                        <li><strong>Moderate Content:</strong> Ensure discussions remain constructive and relevant to the community's purpose.</li>
                        <li><strong>Prevent Abuse:</strong> Promptly address and remove any form of harassment, hate speech, or inappropriate content.</li>
                        <li><strong>Respect Privacy:</strong> Safeguard members' personal information and do not share data outside the community.</li>
                        <li><strong>Stay Active:</strong> Actively engage with members and foster a collaborative atmosphere.</li>
                        <li><strong>Compliance:</strong> Adhere to all platform policies. StrideNex reserves the right to suspend or remove communities that violate these guidelines.</li>
                      </ul>
                    </div>
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id="creator-terms"
                        checked={termsAccepted}
                        onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
                        disabled={isSubmitting}
                        className="mt-0.5"
                      />
                      <label htmlFor="creator-terms" className="text-sm text-slate-700 leading-snug cursor-pointer font-medium">
                        I have read and agree to follow the creator guidelines and terms of use.
                      </label>
                    </div>
                  </div>
                </form>
              </div>

              {createError && (
                <div role="alert" className="mx-6 mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="p-5 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="create-community-form"
                  disabled={isSubmitting || !termsAccepted}
                  className="px-6 py-2.5 rounded-xl font-semibold text-white bg-accent hover:bg-accent-hover transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Community"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
