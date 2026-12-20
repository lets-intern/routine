import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "다예 기록",
  robots: { index: false, follow: false },
};

// 다예 기록은 yesu-story 루틴 사이트를 그대로 임베드합니다.
export default function Page() {
  return (
    <iframe
      src="https://yesu-story.me/routine"
      title="다예 기록"
      style={{
        border: "none",
        width: "100vw",
        height: "100dvh",
        display: "block",
      }}
      allow="clipboard-write; fullscreen"
    />
  );
}
