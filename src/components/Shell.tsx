"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import TopNav from "./TopNav";
import ChatSidebar from "./ChatSidebar";
import UsernameModal from "./UsernameModal";
import { WalletProvider } from "./hooks";
import { TranslateLoader } from "./Language";
import StatsBar from "./StatsBar";
import Footer from "./Footer";
import { MyTablesProvider, TurnBanner } from "./MyTables";
import { SettingsProvider } from "./Settings";
import { IconChevronLeft, IconChevronRight, IconMessageCircle } from "@tabler/icons-react";

const CHAT_KEY = "rb:chatCollapsed";

const isDesktop = () => window.matchMedia("(min-width: 1024px)").matches;

// tab stuck to the chat panel's edge (close) or the window's left edge (open)
const edge =
  "items-center justify-center border border-line bg-[#13141f] text-[#c9cbe0] hover:text-white hover:bg-[#1a1c2b] shadow-[0_4px_14px_rgba(0,0,0,.4)] transition-colors";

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
  // table screens fill the window: no footer, and chat opens from the table's own chat button
  const path = usePathname();
  const full = path.startsWith("/table/") || path.startsWith("/multi");
  const atTable = path.startsWith("/table/");

  // Phones: size the chat overlay to the part of the screen the keyboard leaves visible, so the
  // message box and Send button stay on screen while typing.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const set = () => {
      document.documentElement.style.setProperty("--vvh", `${vv.height}px`);
      document.documentElement.style.setProperty("--vvt", `${vv.offsetTop}px`);
    };
    set();
    vv.addEventListener("resize", set);
    vv.addEventListener("scroll", set);
    return () => {
      vv.removeEventListener("resize", set);
      vv.removeEventListener("scroll", set);
    };
  }, []);
  // table screens are pinned to the window: nothing scrolls or bounces under the table
  useEffect(() => {
    document.documentElement.classList.toggle("locked", full);
    return () => document.documentElement.classList.remove("locked");
  }, [full]);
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
      <TranslateLoader />
      <MyTablesProvider>
        <SettingsProvider>
          <div className={`stars flex flex-col ${full ? "h-[100dvh] overflow-hidden" : "min-h-screen"}`}>
            <div className={`${full ? "shrink-0" : "sticky top-0"} z-50`}>
              {/* at a table on a phone or tablet, the site bars give way to the table */}
              <div className={full ? "max-lg:hidden" : ""}>
                <StatsBar />
              </div>
              <div className={atTable ? "max-sm:hidden" : ""}>
                <TopNav />
              </div>
            </div>
            <div className="flex flex-1 min-h-0">
              <aside
                className={`${chatOpen ? "chat-overlay flex" : "hidden"} ${collapsed ? "lg:hidden" : "lg:flex"} lg:z-30 w-full lg:w-[320px] shrink-0 border-r border-line bg-[#0e0f18] ${
                  full ? "lg:relative lg:h-auto" : "lg:h-[calc(100vh-94px)] lg:sticky lg:top-[94px]"
                }`}
              >
                <ChatSidebar />
                <button
                  type="button"
                  onClick={() => (isDesktop() ? setChatCollapsed(true) : setChatOpen(false))}
                  aria-label="Minimize chat"
                  title="Minimize chat"
                  className={`${edge} flex absolute max-lg:right-2 max-lg:top-2 max-lg:w-9 max-lg:h-9 max-lg:rounded-lg max-lg:border lg:top-1/2 lg:-translate-y-1/2 lg:-right-[22px] lg:w-[22px] lg:h-16 lg:rounded-r-lg lg:border-l-0`}
                >
                  <IconChevronLeft size={18} stroke={2} />
                </button>
              </aside>
              <button
                type="button"
                onClick={() => (isDesktop() ? setChatCollapsed(false) : setChatOpen(true))}
                aria-label="Open chat"
                title="Open chat"
                className={`${edge} ${chatOpen ? "hidden" : "flex"} ${collapsed ? "lg:flex" : "lg:hidden"} fixed z-30 flex-col gap-1 ${
                  full
                    ? "left-0 top-1/2 -translate-y-1/2 w-[26px] h-[72px] rounded-r-lg border-l-0"
                    : "max-lg:left-3 max-lg:bottom-[calc(18px+env(safe-area-inset-bottom))] max-lg:w-11 max-lg:h-11 max-lg:rounded-full max-lg:[&>svg:last-child]:hidden lg:left-0 lg:top-1/2 lg:-translate-y-1/2 lg:w-[26px] lg:h-[72px] lg:rounded-r-lg lg:border-l-0"
                }`}
              >
                <IconMessageCircle size={15} stroke={1.9} />
                <IconChevronRight size={15} stroke={2.2} />
              </button>
              <main className={`flex-1 min-w-0 flex flex-col ${full ? "min-h-0 pb-[env(safe-area-inset-bottom)]" : ""}`}>
                <TurnBanner />
                <div className={full ? "flex-1 min-h-0" : "flex-1"}>{children}</div>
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
