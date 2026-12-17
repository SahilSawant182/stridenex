import { Suspense } from "react";
import type { Metadata } from "next";
import DiscoveryView from "@/components/venturelab/discovery/DiscoveryView";

export const metadata: Metadata = { title: "Idea Discovery · VentureLab · StrideNex" };

export default function Page() {
  // DiscoveryView reads ?offering=, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <DiscoveryView />
    </Suspense>
  );
}
