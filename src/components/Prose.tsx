import Link from "next/link";
import { Fragment } from "react";

/** Renders article text: [text](/path) links and **bold**; everything else is plain. */
export function Prose({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        const link = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link)
          return (
            <Link key={i} href={link[2]} className="text-gold hover:underline">
              {link[1]}
            </Link>
          );
        const bold = p.match(/^\*\*([^*]+)\*\*$/);
        if (bold)
          return (
            <b key={i} className="text-white font-semibold">
              {bold[1]}
            </b>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/** Same text with the markup removed, for JSON-LD and descriptions. */
export const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
