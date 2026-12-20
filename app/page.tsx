import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "은아 · 다예 대시보드",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <div className="rtn-wrap rtn-chooser">
      <div className="rtn-chooser-inner">
        <div className="rtn-chooser-emoji">🌿 🩹</div>
        <h1>누구의 기록으로 갈까요?</h1>
        <div className="rtn-chooser-btns">
          <Link href="/euna" className="rtn-chooser-btn">
            <span>🌿</span>
            <b>은아</b>
            <em>루틴 대시보드</em>
          </Link>
          <Link href="/daye" className="rtn-chooser-btn">
            <span>🩹</span>
            <b>다예</b>
            <em>재활 · 건강 기록</em>
          </Link>
        </div>
        <Link href="/trip" className="rtn-chooser-trip">
          ✈️ 은아의 여행 계획
        </Link>
      </div>
    </div>
  );
}
