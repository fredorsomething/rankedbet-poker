"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import TopNav from "./TopNav";
import ChatSidebar from "./ChatSidebar";
import UsernameModal from "./UsernameModal";
import { WalletProvider } from "./hooks";
import StatsBar from "./StatsBar";
import Footer from "./Footer";
import { MyTablesProvider, TurnBanner } from "./MyTables";
import { SettingsProvider } from "./Settings";

const CHAT_KEY = "rb:chatCollapsed";

/** Arrow pointing at a bar, like "⇤"; `flip` points it the other way. */
function CollapseIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`w-[18px] h-[18px] ${flip ? "rotate-180" : ""}`} fill="none" aria-hidden>
      <path d="M15 4v12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M3 10h9M7 5.5 2.5 10 7 14.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const isDesktop = () => window.matchMedia("(min-width: 1024px)").matches;

const tab =
  "place-items-center w-11 h-11 rounded-xl border border-line bg-[#13141f] text-[#c9cbe0] hover:text-white hover:border-[#3a3f58] shadow-[0_4px_14px_rgba(0,0,0,.45)] transition-colors";

export default function Shell({ children }: { children: React.ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false); // mobile overlay
  const [collapsed, setCollapsed] = useState(false); // desktop sidebar
  useEffect(() => {
    const t = setTimeout(() => setCollapsed(localStorage.getItem(CHAT_KEY) === "1"), 0);
    return () => clearTimeout(t);
  }, []);
  const setChatCollapsed = (v: boolean) => {
    setCollapsed(v);
    localStorage.setItem(CHAT_KEY, v ? "1" : "0");
  };
  // table screens fill the window: no footer, and chat opens from the table's own 💬 button
  const path = usePathname();
  const full = path.startsWith("/table/") || path.startsWith("/multi");
  useEffect(() => {
    const toggle = () => {
      if (isDesktop()) {
        setCollapsed((c) => {
          localStorage.setItem(CHAT_KEY, c ? "0" : "1");
          return !c;
        });
      } else setChatOpen((o) => !o);
    };
    window.addEventListener("rb:toggleChat", toggle);
    return () => window.removeEventListener("rb:toggleChat", toggle);
  }, []);

  return (
    <WalletProvider>
      <MyTablesProvider>
        <SettingsProvider>
          <div className="min-h-screen stars flex flex-col">
            <div className="sticky top-0 z-50">
              <StatsBar />
              <TopNav />
            </div>
            <div className="flex flex-1 min-h-0">
              <aside
                className={`${chatOpen ? "fixed inset-0 top-[94px] z-40 flex" : "hidden"} ${collapsed ? "lg:hidden" : "lg:flex"} lg:z-30 w-full lg:w-[320px] shrink-0 border-r border-line bg-[#0e0f18] lg:h-[calc(100vh-94px)] lg:sticky lg:top-[94px]`}
              >
                <ChatSidebar />
                <button
                  type="button"
                  onClick={() => (isDesktop() ? setChatCollapsed(true) : setChatOpen(false))}
                  aria-label="Minimize chat"
                  title="Minimize chat"
                  className={`${tab} grid absolute max-lg:!w-10 max-lg:!h-10 max-lg:right-3 max-lg:top-2 lg:-right-[56px] lg:bottom-[18px] ${full ? "lg:!hidden" : ""}`}
                >
                  <CollapseIcon />
                </button>
              </aside>
              <button
                type="button"
                onClick={() => (isDesktop() ? setChatCollapsed(false) : setChatOpen(true))}
                aria-label="Open chat"
                title="Open chat"
                className={`${tab} ${chatOpen || full ? "hidden" : "grid"} ${collapsed && !full ? "lg:grid" : "lg:hidden"} fixed left-3 bottom-[18px] z-30`}
              >
                <CollapseIcon flip />
              </button>
              <main className="flex-1 min-w-0 flex flex-col">
                <TurnBanner />
                <div className="flex-1">{children}</div>
                {!full && <Footer />}
              </main>
            </div>
            <UsernameModal />
          </div>
        </SettingsProvider>
      </MyTablesProvider>
    </WalletProvider>
  );
}
