"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import GB from "country-flag-icons/react/3x2/GB";
import ES from "country-flag-icons/react/3x2/ES";
import BR from "country-flag-icons/react/3x2/BR";
import FR from "country-flag-icons/react/3x2/FR";
import DE from "country-flag-icons/react/3x2/DE";
import IT from "country-flag-icons/react/3x2/IT";
import NL from "country-flag-icons/react/3x2/NL";
import PL from "country-flag-icons/react/3x2/PL";
import TR from "country-flag-icons/react/3x2/TR";
import RU from "country-flag-icons/react/3x2/RU";
import UA from "country-flag-icons/react/3x2/UA";
import SA from "country-flag-icons/react/3x2/SA";
import IN from "country-flag-icons/react/3x2/IN";
import BD from "country-flag-icons/react/3x2/BD";
import PK from "country-flag-icons/react/3x2/PK";
import IR from "country-flag-icons/react/3x2/IR";
import IL from "country-flag-icons/react/3x2/IL";
import ID from "country-flag-icons/react/3x2/ID";
import MY from "country-flag-icons/react/3x2/MY";
import PH from "country-flag-icons/react/3x2/PH";
import VN from "country-flag-icons/react/3x2/VN";
import TH from "country-flag-icons/react/3x2/TH";
import CN from "country-flag-icons/react/3x2/CN";
import TW from "country-flag-icons/react/3x2/TW";
import JP from "country-flag-icons/react/3x2/JP";
import KR from "country-flag-icons/react/3x2/KR";
import SE from "country-flag-icons/react/3x2/SE";
import NO from "country-flag-icons/react/3x2/NO";
import DK from "country-flag-icons/react/3x2/DK";
import FI from "country-flag-icons/react/3x2/FI";
import GR from "country-flag-icons/react/3x2/GR";
import CZ from "country-flag-icons/react/3x2/CZ";
import SK from "country-flag-icons/react/3x2/SK";
import RO from "country-flag-icons/react/3x2/RO";
import HU from "country-flag-icons/react/3x2/HU";
import BG from "country-flag-icons/react/3x2/BG";
import RS from "country-flag-icons/react/3x2/RS";
import HR from "country-flag-icons/react/3x2/HR";
import KE from "country-flag-icons/react/3x2/KE";

type Lang = { code: string; name: string; Flag: typeof GB };
export const LANGS: Lang[] = [
  { code: "en", name: "English", Flag: GB },
  { code: "es", name: "Español", Flag: ES },
  { code: "pt", name: "Português", Flag: BR },
  { code: "fr", name: "Français", Flag: FR },
  { code: "de", name: "Deutsch", Flag: DE },
  { code: "it", name: "Italiano", Flag: IT },
  { code: "nl", name: "Nederlands", Flag: NL },
  { code: "pl", name: "Polski", Flag: PL },
  { code: "tr", name: "Türkçe", Flag: TR },
  { code: "ru", name: "Русский", Flag: RU },
  { code: "uk", name: "Українська", Flag: UA },
  { code: "ar", name: "العربية", Flag: SA },
  { code: "hi", name: "हिन्दी", Flag: IN },
  { code: "bn", name: "বাংলা", Flag: BD },
  { code: "ur", name: "اردو", Flag: PK },
  { code: "fa", name: "فارسی", Flag: IR },
  { code: "iw", name: "עברית", Flag: IL },
  { code: "id", name: "Bahasa Indonesia", Flag: ID },
  { code: "ms", name: "Bahasa Melayu", Flag: MY },
  { code: "tl", name: "Filipino", Flag: PH },
  { code: "vi", name: "Tiếng Việt", Flag: VN },
  { code: "th", name: "ไทย", Flag: TH },
  { code: "zh-CN", name: "简体中文", Flag: CN },
  { code: "zh-TW", name: "繁體中文", Flag: TW },
  { code: "ja", name: "日本語", Flag: JP },
  { code: "ko", name: "한국어", Flag: KR },
  { code: "sv", name: "Svenska", Flag: SE },
  { code: "no", name: "Norsk", Flag: NO },
  { code: "da", name: "Dansk", Flag: DK },
  { code: "fi", name: "Suomi", Flag: FI },
  { code: "el", name: "Ελληνικά", Flag: GR },
  { code: "cs", name: "Čeština", Flag: CZ },
  { code: "sk", name: "Slovenčina", Flag: SK },
  { code: "ro", name: "Română", Flag: RO },
  { code: "hu", name: "Magyar", Flag: HU },
  { code: "bg", name: "Български", Flag: BG },
  { code: "sr", name: "Српски", Flag: RS },
  { code: "hr", name: "Hrvatski", Flag: HR },
  { code: "sw", name: "Kiswahili", Flag: KE },
];

const KEY = "rb:lang";

/** The language picked in this browser ("en" when none). Google's translator reads the googtrans cookie. */
function currentLang() {
  if (typeof document === "undefined") return "en";
  const m = document.cookie.match(/(?:^|; )googtrans=\/en\/([^;]+)/);
  return m && LANGS.some((l) => l.code === m[1]) ? m[1] : "en";
}

function setCookie(value: string | null) {
  const host = location.hostname;
  const domains = ["", host, host.includes(".") ? `.${host.split(".").slice(-2).join(".")}` : ""].filter((d, i, a) => a.indexOf(d) === i);
  for (const d of domains) {
    const dom = d ? `; domain=${d}` : "";
    document.cookie = value ? `googtrans=${value}; path=/${dom}; max-age=31536000; samesite=lax` : `googtrans=; path=/${dom}; max-age=0`;
  }
}

function choose(code: string) {
  localStorage.setItem(KEY, code);
  setCookie(code === "en" ? null : `/en/${code}`);
  location.reload();
}

/** Flag button with a dropdown of languages, for the top bar. */
export function LanguagePicker() {
  const [lang, setLang] = useState("en");
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setLang(currentLang()), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const cur = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <>
      <button
        ref={btn}
        type="button"
        translate="no"
        className="notranslate flex items-center gap-1 hover:text-white"
        aria-label={`Language: ${cur.name}`}
        aria-expanded={open}
        onClick={() => {
          const r = btn.current!.getBoundingClientRect();
          setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
          setOpen((o) => !o);
        }}
      >
        <cur.Flag className="w-[18px] h-3 rounded-[2px] shadow-[0_0_0_1px_rgba(255,255,255,.15)]" />
        <IconChevronDown size={12} stroke={2.4} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div className="notranslate fixed inset-0 z-[90]" translate="no" onClick={() => setOpen(false)}>
            <div
              className="absolute w-[220px] max-h-[min(70vh,440px)] overflow-y-auto rounded-xl border border-line bg-[#12131d] shadow-[0_12px_40px_rgba(0,0,0,.6)] p-1"
              style={{ top: pos.top, right: pos.right }}
              onClick={(e) => e.stopPropagation()}
              role="listbox"
              aria-label="Language"
            >
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  role="option"
                  aria-selected={l.code === lang}
                  onClick={() => (l.code === lang ? setOpen(false) : choose(l.code))}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] text-left ${
                    l.code === lang ? "bg-white/10 text-white" : "text-[#c9cbe0] hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <l.Flag className="w-5 h-[14px] shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgba(255,255,255,.15)]" />
                  <span className="flex-1 truncate">{l.name}</span>
                  {l.code === lang && <IconCheck size={14} stroke={2.4} className="text-gold" />}
                </button>
              ))}
              <div className="px-2.5 pt-1.5 pb-1 text-[10.5px] text-muted leading-snug border-t border-line mt-1">
                Machine translated. The English Terms are the binding version.
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

declare global {
  interface Window {
    rbGT?: () => void;
    google?: { translate: { TranslateElement: new (opts: object, el: string) => unknown } };
  }
}

/**
 * Loads Google's page translator only when a language other than English is picked. Also keeps React
 * working while the translator rewrites text nodes (it moves nodes React expects to find).
 */
export function TranslateLoader() {
  useEffect(() => {
    if (currentLang() === "en" || document.getElementById("gt-script")) return;
    const rm = Node.prototype.removeChild;
    Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
      if (child.parentNode !== this) return child;
      return rm.call(this, child) as T;
    };
    const ins = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
      if (ref && ref.parentNode !== this) return node;
      return ins.call(this, node, ref) as T;
    };
    // Numbers and live values stay as they are: amounts keep their USDC/chip form, and React can keep
    // updating them (the translator replaces the text nodes it touches, which freezes live values).
    // Text with a currency sign, no letters at all, or mostly a number ("3.00% APY", "6-max") gets translate="no". Only the
    // attribute is set, never the class, so React re-rendering className doesn't undo it.
    const LETTER = /\p{L}/u;
    const MONEY = /[$€£¥₴…]/;
    const numeric = (t: string) => /\d/.test(t) && (t.match(/\p{L}/gu) ?? []).length <= 4;
    const mark = (e: Element) => {
      if (e.hasAttribute("translate") || e.closest('[translate="no"], .notranslate')) return;
      for (const n of e.childNodes) {
        if (n.nodeType !== 3) continue;
        const t = (n.nodeValue ?? "").trim();
        if (t && (!LETTER.test(t) || MONEY.test(t) || numeric(t))) {
          e.setAttribute("translate", "no");
          return;
        }
      }
    };
    const scan = (n: Node) => {
      if (n.nodeType === 3) {
        if (n.parentElement) mark(n.parentElement);
      } else if (n.nodeType === 1) {
        mark(n as Element);
        (n as Element).querySelectorAll("*").forEach(mark);
      }
    };
    scan(document.body);
    // registered before the translator's own observer, so new content is marked before it's translated
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === "characterData") scan(m.target);
        else m.addedNodes.forEach(scan);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });

    const el = document.createElement("div");
    el.id = "gt-el";
    el.style.display = "none";
    document.body.appendChild(el);
    window.rbGT = () => {
      if (window.google) new window.google.translate.TranslateElement({ pageLanguage: "en", autoDisplay: false }, "gt-el");
    };
    const s = document.createElement("script");
    s.id = "gt-script";
    s.src = "https://translate.google.com/translate_a/element.js?cb=rbGT";
    s.async = true;
    document.body.appendChild(s);
  }, []);
  return null;
}
