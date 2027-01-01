"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import DOMPurify from "dompurify";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { 
  Bell, 
  BellRing, 
  Check, 
  CheckCheck, 
  X, 
  Info, 
  CheckCircle, 
  AlertTriangle, 
  XCircle,
  Clock
} from "lucide-react";
import {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  type Notification,
  type NotificationBell,
} from "@/services/notification.services";

export default function NotificationDropdown({ bell = "dashboard" }: { bell?: NotificationBell }) {
  const router = useRouter();
  const { currentUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeTab, setActiveTab] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async (nextPage = 1, append = false) => {
    if (!append) setLoading(true);
    try {
      const response = await getNotifications(bell, { page: nextPage, limit: 20 }, currentUser);
      const data = response.message.data || [];
      setNotifications((current) => append
        ? [...current, ...data.filter((item) => !current.some((existing) => existing.name === item.name))]
        : data);
      setUnreadCount(response.message.unread_count ?? data.filter(n => n.read === 0).length);
      setTotal(response.message.total ?? response.message.count ?? data.length);
      setPage(nextPage);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      if (!append) setLoading(false);
      setLoadingMore(false);
    }
  }, [bell, currentUser]);

  const fetchNotificationCount = useCallback(async () => {
    try {
      const response = await getNotifications(bell, { page: 1, limit: 1 }, currentUser);
      const notificationsData = response.message.data || [];
      setUnreadCount(response.message.unread_count ?? notificationsData.filter(n => n.read === 0).length);
    } catch (error) {
      console.error('Failed to fetch notification count:', error);
    }
  }, [bell, currentUser]);

  useEffect(() => {
    if (isOpen && currentUser) {
      void Promise.resolve().then(() => fetchNotifications());
    }
  }, [isOpen, currentUser, fetchNotifications]);

  // Initial fetch on mount
  useEffect(() => {
    void Promise.resolve().then(() => fetchNotificationCount());
  }, [currentUser, fetchNotificationCount]);

  // Set up periodic polling for real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      // Keep the loaded pages intact; polling page 1 here would replace them.
      fetchNotificationCount();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchNotificationCount]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await markNotificationAsRead(notificationId, bell, currentUser);
      setNotifications(prev => 
        prev.map(n => n.name === notificationId ? { ...n, read: 1 } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllNotificationsAsRead(bell, currentUser);
      setNotifications(prev => prev.map(n => ({ ...n, read: 1 })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  const handleNotificationClick = async (notification: Notification, clickedHref?: string) => {
    if (notification.read === 0) await handleMarkAsRead(notification.name);
    const href = clickedHref || notification.href || notification.link;
    if (href) {
      setIsOpen(false);
      router.push(href);
    }
  };

  const handleLoadMore = async () => {
    if (loadingMore || notifications.length >= total) return;
    setLoadingMore(true);
    await fetchNotifications(page + 1, true);
  };

  const visibleNotifications = activeTab === "unread"
    ? notifications.filter((notification) => notification.read === 0)
    : notifications;

  const getNotificationIcon = (subject?: string) => {
    // You can customize icons based on notification subject or other criteria
    if (subject?.toLowerCase().includes('event')) {
      return <CheckCircle className="w-4 h-4 text-blue-500" />;
    } else if (subject?.toLowerCase().includes('warning') || subject?.toLowerCase().includes('alert')) {
      return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
    } else if (subject?.toLowerCase().includes('error') || subject?.toLowerCase().includes('failed')) {
      return <XCircle className="w-4 h-4 text-red-500" />;
    } else if (subject?.toLowerCase().includes('success') || subject?.toLowerCase().includes('completed')) {
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    }
    return <Info className="w-4 h-4 text-blue-500" />;
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return `${Math.floor(diffInMinutes / 1440)}d ago`;
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-slate-600 hover:bg-slate-50 rounded-full transition-colors"
      >
        {unreadCount > 0 ? (
          <BellRing className="w-5 h-5" />
        ) : (
          <Bell className="w-5 h-5" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full min-w-[20px] h-5 flex items-center justify-center font-bold px-1">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed right-4 mt-2 lg:absolute lg:right-0 flex max-h-[min(40rem,calc(100dvh-5rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-100 bg-white shadow-xl z-50"
          >
            {/* Header */}
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-slate-600" />
                <h3 className="font-semibold text-slate-900">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-medium">
                    {unreadCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllAsRead}
                    className="p-1 text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded transition-colors"
                    title="Mark all as read"
                  >
                    <CheckCheck className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex border-b border-slate-100 px-4">
              {(["all", "unread"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                    activeTab === tab
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {tab === "all" ? "All" : `Unread${unreadCount > 0 ? ` (${unreadCount})` : ""}`}
                </button>
              ))}
            </div>

            {/* Notifications List */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading ? (
                <div className="flex justify-center items-center py-8">
                  <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : visibleNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-slate-500">
                  <Bell className="w-8 h-8 mb-2 text-slate-300" />
                  <p className="text-sm">{activeTab === "unread" ? "No unread notifications" : "No notifications"}</p>
                  <p className="text-xs text-slate-400 mt-1">You&apos;re all caught up!</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-50">
                  {visibleNotifications.map((notification) => (
                    <motion.div
                      key={notification.name}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className={`p-4 hover:bg-slate-50 transition-colors cursor-pointer ${
                        notification.read === 0 ? 'bg-blue-50/30' : ''
                      }`}
                      onClick={(event) => {
                        const anchor = (event.target as HTMLElement).closest("a[href]");
                        if (anchor) event.preventDefault();
                        void handleNotificationClick(notification, anchor?.getAttribute("href") || undefined);
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5">
                          {getNotificationIcon(notification.subject)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                              <h4 className="text-sm font-semibold text-slate-900 mb-1">
                                {notification.subject}
                              </h4>
                              {notification.email_content && (
                                <div 
                                  className="space-y-1 text-sm text-slate-600 leading-relaxed [&>b]:font-semibold"
                                  dangerouslySetInnerHTML={{
                                    __html: DOMPurify.sanitize(notification.email_content, {
                                      ALLOWED_TAGS: [
                                        "div",
                                        "table",
                                        "tbody",
                                        "tr",
                                        "td",
                                        "p",
                                        "strong",
                                        "b",
                                        "em",
                                        "a",
                                        "span",
                                        "br",
                                        "ul",
                                        "ol",
                                        "li",
                                      ],
                                      ALLOWED_ATTR: [
                                        "href",
                                        "rel",
                                        "style",
                                        "role",
                                        "width",
                                        "cellspacing",
                                        "cellpadding",
                                        "align",
                                      ],
                                      ALLOW_DATA_ATTR: false,
                                    }),
                                  }}
                                />
                              )}
                            </div>
                            {notification.read === 0 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleMarkAsRead(notification.name);
                                }}
                                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors"
                                title="Mark as read"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span className="text-xs text-slate-500">
                              {formatTime(notification.creation)}
                            </span>
                            {notification.read === 0 && (
                              <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
              {!loading && notifications.length > 0 && notifications.length < total && (
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="w-full border-t border-slate-100 px-4 py-3 text-sm font-medium text-blue-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
