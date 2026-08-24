import type { Metadata } from "next";
import RoutineApp from "@/components/RoutineApp";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "다예 기록",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <RoutineApp person="daye" />;
}
