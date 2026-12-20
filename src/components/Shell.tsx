"use client";

import { useState } from "react";
import TopNav from "./TopNav";
import ChatSidebar from "./ChatSidebar";
import UsernameModal from "./UsernameModal";
import { WalletProvider } from "./hooks";
import StatsBar from "./StatsBar";
import Footer from "./Footer";

export default function Shell({ children }: { children: React.ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false);
  return (
    <WalletProvider>
      <div className="min-h-screen stars flex flex-col">
        <div className="sticky top-0 z-50">
          <StatsBar />
          <TopNav onToggleChat={() => setChatOpen((v) => !v)} />
        </div>
        <div className="flex flex-1 min-h-0">
          <aside
            className={`${chatOpen ? "fixed inset-0 top-[94px] z-40 flex" : "hidden"} lg:static lg:flex w-full lg:w-[320px] shrink-0 border-r border-line bg-[#0e0f18] lg:h-[calc(100vh-94px)] lg:sticky lg:top-[94px]`}
          >
            <ChatSidebar />
          </aside>
          <main className="flex-1 min-w-0 flex flex-col">
            <div className="flex-1">{children}</div>
            <Footer />
          </main>
        </div>
        <UsernameModal />
      </div>
    </WalletProvider>
  );
}
