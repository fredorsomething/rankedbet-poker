import Profile from "@/components/Profile";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const name = decodeURIComponent((await params).username);
  return { title: name, description: `${name}'s poker stats, rank and hand history on rankedbet.com.` };
}

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return <Profile username={decodeURIComponent(username)} />;
}
