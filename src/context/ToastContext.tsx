"use client";

import React, { createContext, useContext, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { displayMessage } from "@/utils/error.utils";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info" | "warning";

export interface ToastOptions {
  position?: "top-right" | "bottom-right";
  /** A button inside the toast, e.g. "Undo". Clicking it runs onClick and closes the toast. */
  action?: { label: string; onClick: () => void };
  /** How long the toast stays, in ms (default 5000). */
  duration?: number;
}

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  position?: ToastOptions["position"];
  action?: ToastOptions["action"];
}

interface ToastContextType {
  showToast: (message: string, type: ToastType, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{
  children: React.ReactNode;
  position?: "bottom-right" | "top-right";
}> = ({ children, position = "bottom-right" }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const showToast = useCallback((message: string, type: ToastType, options?: ToastOptions) => {
    const id = Math.random().toString(36).substring(2, 9);
    const text = displayMessage(message, "Unable to display notification.");
    setToasts((prev) => [...prev, { id, message: text, type, position: options?.position, action: options?.action }]);

    // Auto remove after the given duration (5 seconds by default)
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, options?.duration ?? 5000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const getToastStyles = (type: ToastType) => {
    switch (type) {
      case "success":
        return {
          bg: "bg-white/90 border-emerald-100/80 dark:bg-slate-900/90 dark:border-emerald-900/50",
          iconColor: "text-emerald-500",
          textColor: "text-emerald-950 dark:text-emerald-50",
          borderColor: "border-l-emerald-500 border-l-4",
          Icon: CheckCircle,
        };
      case "error":
        return {
          bg: "bg-white/90 border-rose-100/80 dark:bg-slate-900/90 dark:border-rose-900/50",
          iconColor: "text-rose-500",
          textColor: "text-rose-950 dark:text-rose-50",
          borderColor: "border-l-rose-500 border-l-4",
          Icon: AlertCircle,
        };
      case "warning":
        return {
          bg: "bg-white/90 border-amber-100/80 dark:bg-slate-900/90 dark:border-amber-900/50",
          iconColor: "text-amber-500",
          textColor: "text-amber-950 dark:text-amber-50",
          borderColor: "border-l-amber-500 border-l-4",
          Icon: AlertTriangle,
        };
      case "info":
      default:
        return {
          bg: "bg-white/90 border-blue-100/80 dark:bg-slate-900/90 dark:border-blue-900/50",
          iconColor: "text-blue-500",
          textColor: "text-blue-950 dark:text-blue-50",
          borderColor: "border-l-blue-500 border-l-4",
          Icon: Info,
        };
    }
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {mounted && (["top-right", "bottom-right"] as const).map((corner) => createPortal(
        <div className={`fixed ${corner === "top-right" ? "top-5" : "bottom-5"} right-5 z-[9999] flex flex-col gap-3 pointer-events-none max-w-sm w-full p-4`}>
          <AnimatePresence>
            {toasts.filter((toast) => (toast.position ?? position) === corner).map((toast) => {
              const styles = getToastStyles(toast.type);
              const ToastIcon = styles.Icon;
              return (
                <motion.div
                  key={toast.id}
                  layout
                  initial={{ opacity: 0, y: 50, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 350, damping: 25 }}
                  role={toast.type === "error" ? "alert" : "status"}
                  className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border backdrop-blur-md shadow-lg ${styles.bg} ${styles.borderColor} overflow-hidden`}
                >
                  <ToastIcon className={`w-5 h-5 mt-0.5 shrink-0 ${styles.iconColor}`} />
                  <div className="flex-1">
                    <p className={`text-sm font-semibold leading-relaxed ${styles.textColor}`}>
                      {toast.message}
                    </p>
                  </div>
                  {toast.action && (
                    <button
                      type="button"
                      onClick={() => {
                        toast.action?.onClick();
                        removeToast(toast.id);
                      }}
                      className="-my-1 shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-700 active:scale-95 dark:bg-white dark:text-slate-900"
                    >
                      {toast.action.label}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => removeToast(toast.id)}
                    className="text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>,
        document.body,
        corner
      ))}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};
