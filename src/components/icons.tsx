import {
  IconAlien,
  IconAwardFilled,
  IconBolt,
  IconBug,
  IconCards,
  IconCat,
  IconClover,
  IconClubsFilled,
  IconCrown,
  IconDiamond,
  IconDiamondFilled,
  IconDice5,
  IconDog,
  IconDroplet,
  IconFeather,
  IconFish,
  IconFlame,
  IconGhost2,
  IconHeartFilled,
  IconMessageCircle,
  IconMoneybag,
  IconPaw,
  IconPick,
  IconRobot,
  IconShield,
  IconSkull,
  IconSpadeFilled,
  IconSparkles,
  IconSpider,
  IconUfo,
  IconUser,
  type Icon,
} from "@tabler/icons-react";
import { AVATAR_COLORS, LEGACY_AVATARS } from "@/lib/progression";

const AVATAR_ICONS: Record<string, Icon> = {
  fish: IconFish,
  paw: IconPaw,
  cat: IconCat,
  dog: IconDog,
  bug: IconBug,
  spider: IconSpider,
  feather: IconFeather,
  flame: IconFlame,
  alien: IconAlien,
  robot: IconRobot,
  skull: IconSkull,
  ghost: IconGhost2,
  ufo: IconUfo,
  crown: IconCrown,
  cards: IconCards,
  clover: IconClover,
};

/** A player's avatar. Old accounts stored an emoji, which maps onto the matching icon. */
export function Avatar({ a, size = 20, className = "" }: { a?: string | null; size?: number; className?: string }) {
  const key = (a && LEGACY_AVATARS[a]) || a || "cards";
  const I = AVATAR_ICONS[key] ?? IconUser;
  return <I size={size} stroke={1.8} className={`shrink-0 ${className}`} style={{ color: AVATAR_COLORS[key] ?? "#c4b5fd" }} aria-hidden />;
}

const BADGE_ICONS: Record<string, Icon> = {
  crown: IconCrown,
  droplet: IconDroplet,
  diamond: IconDiamond,
  moneybag: IconMoneybag,
  dice: IconDice5,
  bolt: IconBolt,
  sparkles: IconSparkles,
  flame: IconFlame,
  pick: IconPick,
  shield: IconShield,
  message: IconMessageCircle,
};

export function BadgeIcon({ icon, color, size = 14 }: { icon: string; color: string; size?: number }) {
  const I = BADGE_ICONS[icon] ?? IconSparkles;
  return <I size={size} stroke={2} style={{ color }} aria-hidden />;
}

const SUIT_ICONS: Record<string, Icon> = { s: IconSpadeFilled, c: IconClubsFilled, h: IconHeartFilled, d: IconDiamondFilled };

/** A card suit, sized by font size. */
export function SuitIcon({ suit, className = "" }: { suit: string; className?: string }) {
  const I = SUIT_ICONS[suit] ?? IconSpadeFilled;
  return <I className={`inline-block w-[0.9em] h-[0.9em] shrink-0 ${className}`} aria-hidden />;
}

const MEDAL_COLORS = ["#facc15", "#cbd5e1", "#d97706"];

/** Leaderboard position: a gold, silver or bronze medal for the top three, then the number. */
export function Place({ i, size = 22 }: { i: number; size?: number }) {
  if (i > 2) return <>{i + 1}</>;
  return <IconAwardFilled size={size} className="inline-block" style={{ color: MEDAL_COLORS[i] }} aria-label={`#${i + 1}`} />;
}
