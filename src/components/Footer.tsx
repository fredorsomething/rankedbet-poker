"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBrandGithub, IconMail } from "@tabler/icons-react";
import { SITE } from "@/lib/site";
import { DiscordIcon, XIcon } from "./StatsBar";
import { Logo } from "./TopNav";

const LINKS: [string, string][] = [
  ["/learn", "Guides"],
  ["/fairness", "Fairness"],
  ["/terms", "Terms"],
  ["/privacy", "Privacy"],
  ["/terms#responsible-gaming", "Responsible gaming"],
];

export default function Footer() {
  const path = usePathname();
  if (path?.startsWith("/table/")) return null; // keep the poker table full-screen

  return (
    <footer className="mt-14 border-t border-line">
      <div className="max-w-[1100px] mx-auto px-5 sm:px-6 py-8">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <Logo size="sm" />
          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#c3c6da]">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-white">
                {label}
              </Link>
            ))}
          </nav>
          <div className="sm:ml-auto flex items-center gap-4 text-muted">
            <a href={`mailto:${SITE.email}`} className="hover:text-white" aria-label="Email">
              <IconMail size={18} />
            </a>
            <a href={SITE.repo} target="_blank" rel="noreferrer" className="hover:text-white" aria-label="Source code on GitHub">
              <IconBrandGithub size={18} />
            </a>
            {SITE.socials.x && (
              <a href={SITE.socials.x} target="_blank" rel="noreferrer" className="hover:text-white" aria-label="X">
                <XIcon className="w-4 h-4" />
              </a>
            )}
            {SITE.socials.discord && (
              <a href={SITE.socials.discord} target="_blank" rel="noreferrer" className="hover:text-white" aria-label="Discord">
                <DiscordIcon className="w-[18px] h-[18px]" />
              </a>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col sm:flex-row gap-2 sm:gap-6 text-xs text-muted">
          <span>
            © {new Date().getFullYear()} {SITE.operator}
            {SITE.address && ` · ${SITE.address}`}
          </span>
          <span className="sm:ml-auto">
            18+ only. Gambling problem?{" "}
            <a href={SITE.helpUrl} target="_blank" rel="noreferrer" className="text-[#c3c6da] hover:text-white underline">
              Get help
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
