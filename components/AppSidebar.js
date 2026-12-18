"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/bdm", label: "Dashboard", short: "DB" },
  { href: "/beat-plan", label: "Today's Visit Plan", short: "TP" },
  { href: "/follow-ups", label: "Pending Follow-ups", short: "PF" },
  { href: "/priority-outlets", label: "Priority Outlets", short: "PO" },
  { href: "/outlets", label: "All Outlets", short: "AO" },
  { href: "/visit/new", label: "Start Visit", short: "SV" },
  { href: "/management", label: "Management Dashboard", short: "MD" },
];

export default function AppSidebar({ bdms = [], initialBdmCode = "BDM001" }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingBdm, setPendingBdm] = useState(null);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedBdm = pendingBdm ?? initialBdmCode;
  const activeBdm = bdms.find((b) => b.bdmCode === selectedBdm);

  async function handleBdmChange(event) {
    const prevPending = pendingBdm;
    const nextCode = event.target.value;
    setPendingBdm(nextCode);
    setSwitchError(null);
    setSwitching(true);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bdmCode: nextCode,
          role: pathname.startsWith("/management") ? "management" : "bdm",
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setPendingBdm(prevPending);
        setSwitchError(json?.error?.message || "Could not switch BDM.");
        return;
      }
      router.refresh();
    } catch {
      setPendingBdm(prevPending);
      setSwitchError("Network error while switching BDM.");
    } finally {
      setSwitching(false);
    }
  }

  function isActive(href) {
    if (href === "/bdm") {
      return pathname === "/bdm";
    }
    if (href === "/beat-plan") {
      return pathname === "/beat-plan";
    }
    if (href === "/follow-ups") {
      return pathname === "/follow-ups";
    }
    if (href === "/priority-outlets") {
      return pathname === "/priority-outlets";
    }
    if (href === "/outlets") {
      return pathname === "/outlets" || pathname.startsWith("/outlets/");
    }
    if (href === "/visit/new") {
      return pathname.startsWith("/visit");
    }
    if (href === "/management") {
      return pathname.startsWith("/management");
    }
    return false;
  }

  const sidebarContent = (isMobileDrawer = false) => (
    <div className="flex flex-col h-full bg-[#19344D] text-white border-r border-[#274C69]">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-[#274C69]">
        <Link
          href="/bdm"
          onClick={() => isMobileDrawer && setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0"
        >
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#367BA8] text-white text-xs font-bold">
            BDM
          </span>
          {(!collapsed || isMobileDrawer) && (
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                Field Visit Ops
              </div>
              <div className="text-[11px] text-[#DCEAF5] truncate">
                Tamil Nadu Retail
              </div>
            </div>
          )}
        </Link>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg border border-[#367BA8]/50 bg-[#274C69] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#367BA8]"
          >
            Close
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden md:inline-flex rounded-lg border border-[#274C69] bg-[#142A3F] px-2 py-1 text-xs font-medium text-[#DCEAF5] hover:text-white hover:bg-[#274C69]"
          >
            {collapsed ? "→" : "←"}
          </button>
        )}
      </div>

      {/* Active BDM Selector */}
      {(!collapsed || isMobileDrawer) && (
        <div className="px-4 py-3 border-b border-[#274C69] space-y-1.5">
          <label
            htmlFor={isMobileDrawer ? "bdm-selector-mobile" : "bdm-selector"}
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#DCEAF5]"
          >
            Active BDM
          </label>
          <select
            id={isMobileDrawer ? "bdm-selector-mobile" : "bdm-selector"}
            value={selectedBdm}
            disabled={switching || bdms.length === 0}
            onChange={handleBdmChange}
            className="w-full rounded-lg border border-[#367BA8]/50 bg-[#142A3F] px-2.5 py-2 text-xs font-medium text-white focus:border-[#367BA8] focus:outline-none"
          >
            {bdms.map((b) => (
              <option
                key={b.bdmCode}
                value={b.bdmCode}
                className="bg-[#19344D] text-white"
              >
                {b.bdmCode} · {b.name} ({b.territory})
              </option>
            ))}
          </select>
          {switchError && (
            <p className="text-[11px] text-[#FCE5E5]">{switchError}</p>
          )}
        </div>
      )}

      {/* Vertical Navigation */}
      <nav
        aria-label="Main navigation"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1"
      >
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobileDrawer && setMobileOpen(false)}
              aria-current={active ? "page" : undefined}
              title={item.label}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-[#367BA8] text-[#FFFFFF] font-semibold"
                  : "text-[#DCEAF5] hover:bg-[#274C69] hover:text-[#FFFFFF]"
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-mono font-bold ${
                  active
                    ? "bg-[#19344D]/40 text-white"
                    : "bg-[#142A3F] text-[#DCEAF5] border border-[#274C69]"
                }`}
              >
                {item.short}
              </span>
              {(!collapsed || isMobileDrawer) && (
                <span className="truncate">{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Metadata */}
      {(!collapsed || isMobileDrawer) && activeBdm && (
        <div className="px-4 py-3 border-t border-[#274C69] text-[11px] text-[#DCEAF5]">
          <div className="font-medium text-white truncate">
            {activeBdm.name}
          </div>
          <div className="truncate text-[#B8CCE0]">
            Territory: {activeBdm.territory} · {activeBdm.bdmCode}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#19344D] border-b border-[#274C69] text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-lg border border-[#367BA8]/50 bg-[#274C69] px-2.5 py-1.5 text-xs font-semibold text-white"
          >
            Menu
          </button>
          <Link href="/bdm" className="font-bold text-sm text-white truncate">
            Field Visit Ops
          </Link>
        </div>
        <span className="rounded-md bg-[#274C69] border border-[#367BA8]/40 px-2 py-1 text-[11px] font-medium text-[#DCEAF5] truncate max-w-[160px]">
          {activeBdm ? `${activeBdm.bdmCode} · ${activeBdm.territory}` : selectedBdm}
        </span>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div className="w-72 max-w-[85vw] h-full">
            {sidebarContent(true)}
          </div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-[#19344D]/70 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen transition-all duration-150 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        {sidebarContent(false)}
      </aside>
    </>
  );
}
