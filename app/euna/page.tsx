import { Suspense } from "react";
import type { Metadata } from "next";
import RoutineApp from "@/components/RoutineApp";
import { PHOTOS } from "@/lib/photos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "은아 루틴",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <RoutineApp person="euna" photos={PHOTOS} />
    </Suspense>
  );
}
