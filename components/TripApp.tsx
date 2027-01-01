"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { uid } from "@/lib/utils";
import {
  TRIP_STATUSES,
  type Trip,
  type TripItem,
  type TripItemKind,
} from "@/lib/trip";

const SECTIONS: { kind: TripItemKind; emoji: string; title: string; ph: string }[] = [
  { kind: "plan", emoji: "📋", title: "여행 계획", ph: "계획 추가 (예: 오로라 투어 예약)" },
  { kind: "todo", emoji: "✅", title: "투두리스트", ph: "할 일 추가 (예: 항공권 예매)" },
  { kind: "memory", emoji: "📸", title: "추억", ph: "추억 기록 (다녀와서 적어요)" },
];

export default function TripApp() {
  const supabase = useMemo(() => createClient(), []);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [items, setItems] = useState<TripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const router = useRouter();
  const sp = useSearchParams();
  const sel = sp.get("t");
  const setSel = (id: string | null) =>
    router.push(id ? `/trip?t=${id}` : "/trip");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    title: "",
    subtitle: "",
    when_label: "",
    with_who: "",
    category: "장거리",
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [noteEdit, setNoteEdit] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [dayEdit, setDayEdit] = useState<string | null>(null);
  const [dayDraft, setDayDraft] = useState("");
  const [wishAuthor, setWishAuthor] = useState("다예");
  const noteTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const dayTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(""), 1500);
  };

  useEffect(() => {
    if (!supabase) {
      setError("Supabase 연결 정보가 없어요.");
      setLoading(false);
      return;
    }
    let alive = true;
    (async () => {
      const [t, it] = await Promise.all([
        supabase.from("trips").select("*").order("sort").order("created_at"),
        supabase.from("trip_items").select("*").order("sort").order("created_at"),
      ]);
      if (!alive) return;
      if (t.error) setError(t.error.message);
      setTrips((t.data as Trip[]) || []);
      setItems((it.data as TripItem[]) || []);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [supabase]);

  const addTrip = async (preset?: Partial<Trip>) => {
    const title = (preset?.title ?? form.title).trim();
    if (!title) return;
    const row: Trip = {
      id: uid(),
      title,
      subtitle: preset?.subtitle ?? form.subtitle.trim(),
      when_label: preset?.when_label ?? form.when_label.trim(),
      with_who: preset?.with_who ?? form.with_who.trim(),
      emoji: preset?.emoji ?? "✈️",
      status: preset?.status ?? "가고 싶어",
      category: preset?.category ?? form.category,
      sort: trips.length ? Math.max(...trips.map((t) => t.sort)) + 1 : 1,
    };
    setTrips((p) => [...p, row]);
    setForm({ title: "", subtitle: "", when_label: "", with_who: "", category: "장거리" });
    setAdding(false);
    const { error } = await supabase!.from("trips").insert(row);
    if (error) showToast("추가 실패: " + error.message);
  };

  const removeTrip = async (id: string) => {
    setTrips((p) => p.filter((x) => x.id !== id));
    setItems((p) => p.filter((x) => x.trip_id !== id));
    if (sel === id) setSel(null);
    await supabase!.from("trips").delete().eq("id", id);
  };

  const setTripStatus = async (id: string, status: string) => {
    setTrips((p) => p.map((t) => (t.id === id ? { ...t, status } : t)));
    await supabase!.from("trips").update({ status }).eq("id", id);
  };

  const addItem = async (tripId: string, kind: TripItemKind, author = "") => {
    const key = tripId + ":" + kind;
    const text = (drafts[key] || "").trim();
    if (!text) return;
    const row: TripItem = {
      id: uid(),
      trip_id: tripId,
      kind,
      grp: "",
      text,
      note: "",
      author,
      day_todo: "",
      done: false,
      sort:
        1000 + items.filter((i) => i.trip_id === tripId && i.kind === kind).length,
    };
    setItems((p) => [...p, row]);
    setDrafts((d) => ({ ...d, [key]: "" }));
    const { error } = await supabase!.from("trip_items").insert(row);
    if (error) showToast("추가 실패: " + error.message);
  };
  const toggleItem = async (id: string) => {
    const cur = items.find((i) => i.id === id);
    if (!cur) return;
    const nv = !cur.done;
    setItems((p) => p.map((i) => (i.id === id ? { ...i, done: nv } : i)));
    const { error } = await supabase!
      .from("trip_items")
      .update({ done: nv })
      .eq("id", id);
    if (error) showToast("저장 실패: " + error.message);
  };
  const removeItem = async (id: string) => {
    setItems((p) => p.filter((i) => i.id !== id));
    await supabase!.from("trip_items").delete().eq("id", id);
  };
  const updateNote = (id: string, note: string) => {
    setItems((p) => p.map((i) => (i.id === id ? { ...i, note } : i)));
    if (!supabase) return;
    if (noteTimers.current[id]) clearTimeout(noteTimers.current[id]);
    noteTimers.current[id] = setTimeout(() => {
      supabase
        .from("trip_items")
        .update({ note })
        .eq("id", id)
        .then(({ error }) => error && showToast("저장 실패: " + error.message));
    }, 600);
  };
  const updateDayTodo = (id: string, day_todo: string) => {
    setItems((p) => p.map((i) => (i.id === id ? { ...i, day_todo } : i)));
    if (!supabase) return;
    if (dayTimers.current[id]) clearTimeout(dayTimers.current[id]);
    dayTimers.current[id] = setTimeout(() => {
      supabase
        .from("trip_items")
        .update({ day_todo })
        .eq("id", id)
        .then(({ error }) => error && showToast("저장 실패: " + error.message));
    }, 600);
  };
  const saveDayTodo = (id: string) => {
    if (dayTimers.current[id]) clearTimeout(dayTimers.current[id]);
    setItems((p) => p.map((i) => (i.id === id ? { ...i, day_todo: dayDraft } : i)));
    setDayEdit(null);
    if (!supabase) return;
    supabase
      .from("trip_items")
      .update({ day_todo: dayDraft })
      .eq("id", id)
      .then(({ error }) =>
        error ? showToast("저장 실패: " + error.message) : showToast("저장됨 ✓")
      );
  };

  const trip = trips.find((t) => t.id === sel) || null;

  const renderCard = (t: Trip) => {
    const todos = items.filter((i) => i.trip_id === t.id && i.kind === "todo");
    const todoDone = todos.filter((i) => i.done).length;
    return (
      <section
        key={t.id}
        className="rtn-card rtn-trip-card"
        onClick={() => setSel(t.id)}
      >
        <div className="rtn-trip-card-emoji">{t.emoji}</div>
        <div className="rtn-trip-card-body">
          <div className="rtn-trip-card-top">
            <b>{t.title}</b>
            <span className="rtn-trip-status">{t.status}</span>
          </div>
          {t.subtitle && <p>{t.subtitle}</p>}
          <div className="rtn-trip-meta">
            {t.when_label && <span>🗓️ {t.when_label}</span>}
            {t.with_who && <span>🧑‍🤝‍🧑 {t.with_who}</span>}
            {todos.length > 0 && (
              <span>
                ✅ {todoDone}/{todos.length}
              </span>
            )}
          </div>
        </div>
        <button
          className="rtn-mng-del"
          onClick={(e) => {
            e.stopPropagation();
            if (confirm(`'${t.title}' 여행을 삭제할까요?`)) removeTrip(t.id);
          }}
          aria-label="삭제"
        >
          ✕
        </button>
      </section>
    );
  };

  return (
    <div className="rtn-wrap">
      <header className="rtn-top">
        <a className="rtn-brand" href="/">
          <span className="rtn-mark">✈️</span>
          <b>은아의 여행</b>
        </a>
        <div className={`rtn-sync${loading ? "" : " live"}`}>
          <span className="rtn-dot" />
          {loading ? "연결 중" : error ? "오류" : "저장됨"}
        </div>
      </header>

      <main className="rtn-main">
        {error && (
          <div className="rtn-card rtn-error">
            <b>불러오지 못했어요.</b>
            <div>{error}</div>
          </div>
        )}

        {trip ? (
          /* ───── 여행 상세 ───── */
          <div className="rtn-trip-detail">
            <div className="rtn-flow-bar">
              <button className="rtn-iconbtn" onClick={() => setSel(null)} aria-label="목록으로">
                ‹
              </button>
              <b>
                {trip.emoji} {trip.title}
              </b>
              <span style={{ width: 40 }} />
            </div>

            <section className="rtn-card rtn-trip-head">
              {trip.subtitle && <p className="rtn-trip-sub">{trip.subtitle}</p>}
              <div className="rtn-trip-meta">
                {trip.when_label && <span>🗓️ {trip.when_label}</span>}
                {trip.with_who && <span>🧑‍🤝‍🧑 {trip.with_who}</span>}
              </div>
              <div className="rtn-choices" style={{ marginTop: 12 }}>
                {TRIP_STATUSES.map((s) => (
                  <button
                    key={s}
                    className={`rtn-choice${trip.status === s ? " on" : ""}`}
                    onClick={() => setTripStatus(trip.id, s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </section>

            {(() => {
              const wishes = items.filter(
                (i) => i.trip_id === trip.id && i.kind === "wish"
              );
              const key = trip.id + ":wish";
              const addWish = () => addItem(trip.id, "wish", wishAuthor);
              return (
                <section className="rtn-card rtn-section rtn-wish">
                  <h2 className="rtn-section-title">
                    <span>💭</span>하고 싶은거 맘껏 써두기
                  </h2>
                  {wishes.length === 0 && (
                    <p className="rtn-trip-empty">
                      이 여행에서 하고 싶은 걸 자유롭게 적어보세요!
                    </p>
                  )}
                  <ul className="rtn-trip-items">
                    {wishes.map((w) => (
                      <li key={w.id} className="rtn-trip-item rtn-wish-item">
                        <span
                          className="rtn-wish-author"
                          data-who={w.author || "?"}
                        >
                          {w.author || "?"}
                        </span>
                        <span className="rtn-trip-textwrap">
                          <span className="rtn-trip-text">{w.text}</span>
                        </span>
                        <button
                          className="rtn-mng-del"
                          onClick={() => removeItem(w.id)}
                          aria-label="삭제"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="rtn-wish-authorpick">
                    <span className="rtn-wish-authorlabel">누가 쓰나요?</span>
                    {["다예", "은아"].map((a) => (
                      <button
                        key={a}
                        className={`rtn-choice${wishAuthor === a ? " on" : ""}`}
                        onClick={() => setWishAuthor(a)}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  <div className="rtn-todo-add">
                    <input
                      value={drafts[key] || ""}
                      placeholder="하고 싶은 거 적기"
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, [key]: e.target.value }))
                      }
                      onKeyDown={(e) => e.key === "Enter" && addWish()}
                    />
                    <button onClick={addWish}>추가</button>
                  </div>
                </section>
              );
            })()}

            {SECTIONS.map((sec) => {
              const list = items.filter(
                (i) => i.trip_id === trip.id && i.kind === sec.kind
              );
              const key = trip.id + ":" + sec.kind;
              return (
                <section key={sec.kind} className="rtn-card rtn-section">
                  <h2 className="rtn-section-title">
                    <span>{sec.emoji}</span>
                    {sec.title}
                  </h2>
                  {list.length === 0 && (
                    <p className="rtn-trip-empty">아직 없어요. 아래에서 추가해보세요.</p>
                  )}
                  {(() => {
                    const groups: { grp: string; rows: TripItem[] }[] = [];
                    for (const i of list) {
                      let g = groups.find((x) => x.grp === i.grp);
                      if (!g) {
                        g = { grp: i.grp, rows: [] };
                        groups.push(g);
                      }
                      g.rows.push(i);
                    }
                    return groups.map((g) => (
                      <div key={g.grp || "_"} className="rtn-trip-group">
                        {g.grp && <div className="rtn-trip-grouptitle">{g.grp}</div>}
                        <ul className="rtn-trip-items">
                          {g.rows.map((i) => (
                            <li
                              key={i.id}
                              className={`rtn-trip-item${i.kind === "todo" && i.done ? " done" : ""}`}
                            >
                              {i.kind === "todo" ? (
                                <button
                                  className={`rtn-box${i.done ? " on" : ""}`}
                                  onClick={() => toggleItem(i.id)}
                                >
                                  {i.done ? "✓" : ""}
                                </button>
                              ) : (
                                <span className="rtn-trip-dot">
                                  {i.kind === "memory" ? "📸" : "•"}
                                </span>
                              )}
                              <span className="rtn-trip-textwrap">
                                {i.kind === "plan" ? (
                                  <button
                                    className="rtn-trip-text rtn-trip-daybtn"
                                    onClick={() => {
                                      if (dayEdit === i.id) setDayEdit(null);
                                      else {
                                        setDayEdit(i.id);
                                        setDayDraft(i.day_todo || "");
                                      }
                                    }}
                                  >
                                    {i.text}
                                  </button>
                                ) : (
                                  <span className="rtn-trip-text">{i.text}</span>
                                )}
                                {i.kind !== "todo" && i.note && (
                                  <span className="rtn-trip-note">{i.note}</span>
                                )}
                                {i.kind === "plan" &&
                                  (dayEdit === i.id ? (
                                    <div className="rtn-trip-daytodorow">
                                      <textarea
                                        className="rtn-trip-daytodoedit"
                                        autoFocus
                                        value={dayDraft}
                                        placeholder="이 날 할 일을 적어보세요"
                                        onChange={(e) => {
                                          setDayDraft(e.target.value);
                                          updateDayTodo(i.id, e.target.value);
                                        }}
                                      />
                                      <button
                                        className="rtn-trip-daytodosave"
                                        onClick={() => saveDayTodo(i.id)}
                                        aria-label="저장"
                                      >
                                        ✓
                                      </button>
                                    </div>
                                  ) : i.day_todo ? (
                                    <button
                                      className="rtn-trip-daytodo"
                                      onClick={() => {
                                        setDayEdit(i.id);
                                        setDayDraft(i.day_todo || "");
                                      }}
                                    >
                                      {i.day_todo}
                                    </button>
                                  ) : (
                                    <button
                                      className="rtn-trip-noteadd"
                                      onClick={() => {
                                        setDayEdit(i.id);
                                        setDayDraft("");
                                      }}
                                    >
                                      ＋ 그날 할일
                                    </button>
                                  ))}
                                {i.kind === "todo" &&
                                  (noteEdit === i.id ? (
                                    <textarea
                                      className="rtn-trip-noteedit"
                                      autoFocus
                                      value={noteDraft}
                                      placeholder="메모를 적어보세요"
                                      onChange={(e) => {
                                        setNoteDraft(e.target.value);
                                        updateNote(i.id, e.target.value);
                                      }}
                                      onBlur={() => setNoteEdit(null)}
                                    />
                                  ) : i.note ? (
                                    <button
                                      className="rtn-trip-note rtn-trip-note-btn"
                                      onClick={() => {
                                        setNoteEdit(i.id);
                                        setNoteDraft(i.note);
                                      }}
                                    >
                                      {i.note}
                                    </button>
                                  ) : (
                                    <button
                                      className="rtn-trip-noteadd"
                                      onClick={() => {
                                        setNoteEdit(i.id);
                                        setNoteDraft("");
                                      }}
                                    >
                                      ＋ 메모
                                    </button>
                                  ))}
                              </span>
                              {i.kind !== "plan" && (
                                <button
                                  className="rtn-mng-del"
                                  onClick={() => removeItem(i.id)}
                                  aria-label="삭제"
                                >
                                  ✕
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ));
                  })()}
                  {sec.kind !== "plan" && (
                    <div className="rtn-todo-add">
                      <input
                        value={drafts[key] || ""}
                        placeholder={sec.ph}
                        onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                        onKeyDown={(e) => e.key === "Enter" && addItem(trip.id, sec.kind)}
                      />
                      <button onClick={() => addItem(trip.id, sec.kind)}>추가</button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          /* ───── 여행 목록 ───── */
          <div className="rtn-trip-list">
            <p className="rtn-trip-lead">은아가 앞으로 가고 싶은 여행들 ✈️</p>

            {(() => {
              const years = [...new Set(trips.map((t) => t.when_label).filter(Boolean))].sort(
                (a, b) => (parseInt(a) || 0) - (parseInt(b) || 0)
              );
              if (years.length === 0) return null;
              const cell = (t?: Trip) =>
                t ? (
                  <button className="rtn-sum-cell" onClick={() => setSel(t.id)}>
                    {t.emoji} {t.title}
                  </button>
                ) : (
                  <span className="rtn-sum-dash">–</span>
                );
              return (
                <section className="rtn-card rtn-sum">
                  <h3 className="rtn-sum-title">📋 한눈에 보기</h3>
                  <div className="rtn-sum-table">
                    <div className="rtn-sum-row rtn-sum-head">
                      <span>연도</span>
                      <span>✈️ 장거리</span>
                      <span>🧳 단거리</span>
                    </div>
                    {years.map((y) => (
                      <div key={y} className="rtn-sum-row">
                        <span className="rtn-sum-year">{y}</span>
                        {cell(trips.find((t) => t.when_label === y && t.category === "장거리"))}
                        {cell(trips.find((t) => t.when_label === y && t.category === "단거리"))}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {(() => {
              const cats = [
                { id: "장거리", label: "✈️ 장거리 여행" },
                { id: "단거리", label: "🧳 단거리 여행" },
              ];
              const others = trips.filter(
                (t) => !cats.some((c) => c.id === t.category)
              );
              return (
                <>
                  {cats
                    .filter((c) => trips.some((t) => t.category === c.id))
                    .map((c) => (
                      <div key={c.id} className="rtn-trip-catgroup">
                        <h3 className="rtn-trip-cathead">{c.label}</h3>
                        {trips.filter((t) => t.category === c.id).map(renderCard)}
                      </div>
                    ))}
                  {others.length > 0 && (
                    <div className="rtn-trip-catgroup">{others.map(renderCard)}</div>
                  )}
                </>
              );
            })()}

            {!loading && trips.length === 0 && (
              <button
                className="rtn-mng-add"
                style={{ marginTop: 6 }}
                onClick={() =>
                  addTrip({
                    title: "덴마크 · 노르웨이 · 스페인",
                    subtitle: "🇩🇰 코펜하겐 · 🇳🇴 오슬로/피오르 · 🇪🇸 바르셀로나",
                    when_label: "2027",
                    with_who: "다예와",
                    emoji: "🌍",
                    status: "계획 중",
                  })
                }
              >
                2027 덴마크·노르웨이·스페인 여행부터 추가하기
              </button>
            )}

            {adding ? (
              <section className="rtn-card">
                <label className="rtn-mng-field">
                  <span className="rtn-mng-label">여행 이름</span>
                  <input
                    className="rtn-mng-input"
                    autoFocus
                    value={form.title}
                    placeholder="예: 제주도 한 달 살기"
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </label>
                <label className="rtn-mng-field">
                  <span className="rtn-mng-label">목적지 / 설명</span>
                  <input
                    className="rtn-mng-input"
                    value={form.subtitle}
                    placeholder="예: 바르셀로나, 마드리드"
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  />
                </label>
                <div className="rtn-trip-form-row">
                  <label className="rtn-mng-field" style={{ flex: 1 }}>
                    <span className="rtn-mng-label">언제</span>
                    <input
                      className="rtn-mng-input"
                      value={form.when_label}
                      placeholder="2027"
                      onChange={(e) => setForm({ ...form, when_label: e.target.value })}
                    />
                  </label>
                  <label className="rtn-mng-field" style={{ flex: 1 }}>
                    <span className="rtn-mng-label">누구와</span>
                    <input
                      className="rtn-mng-input"
                      value={form.with_who}
                      placeholder="다예와"
                      onChange={(e) => setForm({ ...form, with_who: e.target.value })}
                    />
                  </label>
                </div>
                <div className="rtn-mng-field">
                  <span className="rtn-mng-label">종류</span>
                  <div className="rtn-choices">
                    {["장거리", "단거리"].map((c) => (
                      <button
                        key={c}
                        className={`rtn-choice${form.category === c ? " on" : ""}`}
                        onClick={() => setForm({ ...form, category: c })}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rtn-q-answer-btns">
                  <button className="rtn-q-cancel" onClick={() => setAdding(false)}>
                    취소
                  </button>
                  <button className="rtn-q-save" onClick={() => addTrip()}>
                    추가
                  </button>
                </div>
              </section>
            ) : (
              <button className="rtn-trip-addbtn" onClick={() => setAdding(true)}>
                ＋ 여행 추가
              </button>
            )}
          </div>
        )}
      </main>

      <div id="toast" className={toast ? "show" : ""}>
        {toast}
      </div>
    </div>
  );
}
