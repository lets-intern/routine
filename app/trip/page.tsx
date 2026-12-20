import { Suspense } from "react";
import type { Metadata } from "next";
import TripApp from "@/components/TripApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "은아의 여행",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TripApp />
    </Suspense>
  );
}
