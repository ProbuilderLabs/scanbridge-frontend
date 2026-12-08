import { HomeContent } from "@/components/site/HomeContent";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { fetchNetworkStats } from "@/lib/api/stats";

export default async function Home() {
  const stats = await fetchNetworkStats();
  return (
    <>
      <SiteHeader />
      <HomeContent stats={stats} />
      <SiteFooter />
    </>
  );
}
