"use client";

import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Navbar from "./Navbar";
import { type DashboardRole } from "@/config/dashboardNavigation";

interface DashboardLayoutProps {
  children: React.ReactNode;
  role: DashboardRole;
}

export default function DashboardLayout({ children, role }: DashboardLayoutProps) {
  const { isAuthenticated, isInitialized } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const isShortsPage = pathname.endsWith("/shorts");

  /** Mentors on phones get the sidebar as a drawer, so review pages have the full width. */
  const phoneDrawer = role === "mentor";
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  useEffect(() => {
    if (isShortsPage) {
      setIsSidebarCollapsed(true);
    }
  }, [isShortsPage]);

  useEffect(() => {
    if (isInitialized && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isInitialized, router]);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null; // Return null while redirecting
  }

  return (
    <div className={`min-h-screen flex transition-colors duration-300 ${isShortsPage ? 'bg-[#0f0f0f]' : 'bg-slate-50'}`}>
      <div className={phoneDrawer ? "hidden md:contents" : "contents"}>
        <Sidebar
          role={role}
          collapsed={isSidebarCollapsed}
          onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />
      </div>
      {phoneDrawer && drawerOpen && (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-[60] flex md:hidden">
          <Sidebar role={role} isMobile onClose={() => setDrawerOpen(false)} />
          <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="flex-1 bg-slate-900/50" />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 transition-all duration-300">
        <Navbar role={role} onMenuClick={phoneDrawer ? () => setDrawerOpen(true) : undefined} />
        
        <main className={`flex-1 overflow-y-auto transition-all duration-300 ${isShortsPage ? 'p-0 overflow-hidden bg-[#0f0f0f]' : 'p-6 lg:p-8 bg-slate-50'}`}>
          {children}
        </main>
      </div>
    </div>
  );
}