"use client";

import { useState } from "react";
import TopNav from "./TopNav";
import ChatSidebar from "./ChatSidebar";
import UsernameModal from "./UsernameModal";
import { WalletProvider } from "./hooks";

export default function Shell({ children }: { children: React.ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false);
  return (
    <WalletProvider>
      <div className="min-h-screen stars flex flex-col">
        <TopNav onToggleChat={() => setChatOpen((v) => !v)} />
        <div className="flex flex-1 min-h-0">
          <aside
            className={`${chatOpen ? "fixed inset-0 top-[64px] z-40 flex" : "hidden"} lg:static lg:flex w-full lg:w-[320px] shrink-0 border-r border-line bg-[#0e0f18] lg:h-[calc(100vh-64px)] lg:sticky lg:top-[64px]`}
          >
            <ChatSidebar />
          </aside>
          <main className="flex-1 min-w-0">{children}</main>
        </div>
        <UsernameModal />
      </div>
    </WalletProvider>
  );
}
