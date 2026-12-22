import Profile from "@/components/Profile";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const name = decodeURIComponent((await params).username);
  return pageMeta(`${name}'s profile`, `${name}'s poker stats, rank and hand history on rankedbet.com.`);
}

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return <Profile username={decodeURIComponent(username)} />;
}
