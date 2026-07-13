"use client";

import { useEffect, useMemo, useState } from "react";
import { RtnStoreProvider, useRtn } from "./store";
import {
  ALL_CHECK_KEYS,
  BODYS,
  CHECK_SECTIONS,
  DAYE_CARE,
  DAYE_REHAB_SUGGESTIONS,
  DAYE_REHAB_TARGET,
  MOODS,
  PERSONS,
  QUESTIONS,
  STEPS,
  type Choice,
  type RtnItem,
  type Step,
} from "@/lib/constants";
import type { RtnDay } from "@/lib/types";
import { addDays, ymd } from "@/lib/utils";

function daysBetween(fromStr: string, toStr: string): number {
  const a = new Date(fromStr + "T00:00").getTime();
  const b = new Date(toStr + "T00:00").getTime();
  return Math.round((b - a) / 86400000);
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function fmtKDate(date: string): string {
  const d = new Date(date + "T00:00");
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

function dayPct(rec: RtnDay | undefined, keys: string[] = ALL_CHECK_KEYS): number {
  if (!rec || keys.length === 0) return 0;
  const done = keys.filter((k) => rec.checks[k]).length;
  return Math.round((done / keys.length) * 100);
}

// 체크 key → 라벨 (모아보기에서 사용)
const CHECK_LABELS: Record<string, string> = {};
STEPS.forEach((s) => {
  if (s.kind === "checks")
    s.items.forEach((it) => {
      if (it.kind === "check") CHECK_LABELS[it.key] = it.label;
    });
});
const MOOD_MAP = Object.fromEntries(MOODS.map((m) => [m.key, m]));
const BODY_MAP = Object.fromEntries(BODYS.map((b) => [b.key, b]));

function fmtMD(date: string): string {
  const d = new Date(date + "T00:00");
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/* ───────────────────────── 항목 렌더러 (체크 · 시각) ───────────────────────── */

function ItemRow({ it, date }: { it: RtnItem; date: string }) {
  const { getDay, toggleCheck, setTime, setNum, setText } = useRtn();
  const day = getDay(date);

  if (it.kind === "time") {
    return (
      <label className="rtn-field">
        <span className="rtn-field-label">
          {it.label}
          {it.target && <em className="rtn-target">목표 {it.target}</em>}
        </span>
        <input
          type="time"
          value={day.times[it.key] || ""}
          onChange={(e) => setTime(date, it.key, e.target.value)}
        />
      </label>
    );
  }

  if (it.kind === "number") {
    return (
      <label className="rtn-field">
        <span className="rtn-field-label">{it.label}</span>
        <span className="rtn-numfield">
          <input
            type="number"
            min={0}
            step="0.1"
            inputMode="decimal"
            placeholder="0"
            value={day.nums[it.key] ? String(day.nums[it.key]) : ""}
            onChange={(e) => setNum(date, it.key, Number(e.target.value) || 0)}
          />
          {it.unit && <i>{it.unit}</i>}
        </span>
      </label>
    );
  }

  const on = !!day.checks[it.key];
  return (
    <div className="rtn-item">
      <button
        className={`rtn-check${on ? " on" : ""}`}
        onClick={() => toggleCheck(date, it.key)}
      >
        <span className="rtn-box">{on ? "✓" : ""}</span>
        <span className="rtn-check-label">{it.label}</span>
      </button>

      {on && it.minutes && (
        <div className="rtn-addon">
          <input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="0"
            value={day.nums[it.key + "_min"] ? String(day.nums[it.key + "_min"]) : ""}
            onChange={(e) => setNum(date, it.key + "_min", Number(e.target.value) || 0)}
          />
          <span>분 탔어요</span>
        </div>
      )}
      {on && it.menu && (
        <div className="rtn-addon">
          <input
            type="text"
            placeholder="무엇을 먹었나요?"
            value={day.texts[it.key + "_menu"] || ""}
            onChange={(e) => setText(date, it.key + "_menu", e.target.value)}
          />
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 스텝 본문 ───────────────────────── */

function ChoiceRow({
  options,
  field,
  date,
  big,
}: {
  options: Choice[];
  field: "mood" | "body";
  date: string;
  big?: boolean;
}) {
  const { getDay, setChoice } = useRtn();
  const sel = getDay(date)[field];
  return (
    <div className={`rtn-choices${big ? " big" : ""}`}>
      {options.map((c) => (
        <button
          key={c.key}
          className={`rtn-choice${sel === c.key ? " on" : ""}`}
          onClick={() => setChoice(date, field, c.key)}
        >
          <span>{c.emoji}</span>
          {c.label}
        </button>
      ))}
    </div>
  );
}

function TodoBlock({ date }: { date: string }) {
  const { getDay, addTodo, toggleTodo, editTodo, removeTodo } = useRtn();
  const day = getDay(date);
  const [draft, setDraft] = useState("");

  const add = () => {
    const t = draft.trim();
    if (!t) return;
    addTodo(date, t);
    setDraft("");
  };

  return (
    <div className="rtn-todos">
      <div className="rtn-todo-add">
        <input
          type="text"
          placeholder="할 일을 입력하고 Enter"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button onClick={add}>추가</button>
      </div>
      {day.todos.length === 0 ? (
        <p className="rtn-todo-empty">아직 추가한 투두가 없어요</p>
      ) : (
        <ul className="rtn-todo-list">
          {day.todos.map((t) => (
            <li key={t.id} className={t.done ? "done" : ""}>
              <button
                className={`rtn-box${t.done ? " on" : ""}`}
                onClick={() => toggleTodo(date, t.id)}
              >
                {t.done ? "✓" : ""}
              </button>
              <input
                value={t.text}
                onChange={(e) => editTodo(date, t.id, e.target.value)}
              />
              <button className="rtn-todo-del" onClick={() => removeTodo(date, t.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StepBody({ step, date }: { step: Step; date: string }) {
  const { getDay, setTime, setField, customItems } = useRtn();
  const day = getDay(date);

  switch (step.kind) {
    case "mood":
      return <ChoiceRow options={MOODS} field="mood" date={date} big />;
    case "body":
      return <ChoiceRow options={BODYS} field="body" date={date} big />;
    case "time":
      return (
        <div className="rtn-time-big">
          <input
            type="time"
            value={day.times[step.key] || ""}
            onChange={(e) => setTime(date, step.key, e.target.value)}
          />
          {step.target && <span className="rtn-target">목표 {step.target}</span>}
        </div>
      );
    case "todos":
      return <TodoBlock date={date} />;
    case "note":
      return (
        <textarea
          className="rtn-note"
          placeholder={step.placeholder}
          value={day[step.field]}
          onChange={(e) => setField(date, step.field, e.target.value)}
        />
      );
    case "checks": {
      // 내장 항목 + 이 시간대에 사용자가 추가한 항목
      const extra: RtnItem[] = customItems
        .filter((c) => c.section === step.id)
        .map((c) => ({ key: c.id, label: c.label, kind: "check" }));
      return (
        <div className="rtn-items">
          {[...step.items, ...extra].map((it) => (
            <ItemRow key={it.key} it={it} date={date} />
          ))}
        </div>
      );
    }
  }
}

/* ───────────────────────── 단계별 플로우 ───────────────────────── */

function DayFlow({
  date,
  onBack,
  onOverview,
}: {
  date: string;
  onBack: () => void;
  onOverview: () => void;
}) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  const stepEmoji = step.kind === "checks" ? step.emoji : "🌿";

  return (
    <div className="rtn-flow">
      <div className="rtn-flow-bar">
        <button className="rtn-iconbtn" onClick={onBack} aria-label="달력으로">
          ‹
        </button>
        <b>{fmtKDate(date)}</b>
        <button className="rtn-textbtn" onClick={onOverview}>
          한눈에 보기
        </button>
      </div>

      <div className="rtn-progress-line">
        {STEPS.map((s, idx) => (
          <span
            key={s.id}
            className={`seg${idx < i ? " done" : ""}${idx === i ? " cur" : ""}`}
            onClick={() => setI(idx)}
          />
        ))}
      </div>

      <div className="rtn-step" key={step.id}>
        <div className="rtn-step-emoji">{stepEmoji}</div>
        <h2 className="rtn-step-q">{step.q}</h2>
        {step.sub && <p className="rtn-step-sub">{step.sub}</p>}
        <div className="rtn-step-body">
          <StepBody step={step} date={date} />
        </div>
      </div>

      <div className="rtn-flow-nav">
        <button className="rtn-nav-prev" disabled={i === 0} onClick={() => setI(i - 1)}>
          이전
        </button>
        <span className="rtn-step-count">
          {i + 1} / {STEPS.length}
        </span>
        {last ? (
          <button className="rtn-nav-next done" onClick={onBack}>
            기록 완료 ✓
          </button>
        ) : (
          <button className="rtn-nav-next" onClick={() => setI(i + 1)}>
            다음 →
          </button>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── 한눈에 보기 (전체 편집) ───────────────────────── */

function DayOverview({
  date,
  onBack,
  onFlow,
}: {
  date: string;
  onBack: () => void;
  onFlow: () => void;
}) {
  return (
    <div className="rtn-overview">
      <div className="rtn-flow-bar">
        <button className="rtn-iconbtn" onClick={onBack} aria-label="달력으로">
          ‹
        </button>
        <b>{fmtKDate(date)}</b>
        <button className="rtn-textbtn" onClick={onFlow}>
          단계별로
        </button>
      </div>

      {STEPS.map((step) => (
        <section key={step.id} className="rtn-card rtn-ov-sec">
          <h3 className="rtn-ov-title">
            <span>{step.kind === "checks" ? step.emoji : "🌿"}</span>
            {step.q}
          </h3>
          <StepBody step={step} date={date} />
        </section>
      ))}
    </div>
  );
}

/* ───────────────────────── 캘린더 대시보드 ───────────────────────── */

/* ───────────────────────── 오늘의 질문 ───────────────────────── */

function QuestionCard() {
  const { getDay, addAnswer } = useRtn();
  const today = ymd(new Date());
  const dayNum = Math.floor(new Date(today + "T00:00").getTime() / 86400000);
  const [extra, setExtra] = useState(0);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const idx = (((dayNum + extra) % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length;
  const question = QUESTIONS[idx];
  const answeredToday = getDay(today).qa.some((x) => x.q === question);

  const save = () => {
    const a = draft.trim();
    if (!a) return;
    addAnswer(today, question, a);
    setDraft("");
    setWriting(false);
  };

  const next = () => {
    setExtra((e) => e + 1);
    setWriting(false);
    setDraft("");
  };

  return (
    <section className="rtn-card rtn-qcard">
      <div className="rtn-q-label">💭 오늘 은아가 생각해볼 질문</div>
      <p className="rtn-q-text">{question}</p>

      {writing ? (
        <div className="rtn-q-answer">
          <textarea
            autoFocus
            placeholder="여기에 답을 적어보세요…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="rtn-q-answer-btns">
            <button className="rtn-q-cancel" onClick={() => setWriting(false)}>
              취소
            </button>
            <button className="rtn-q-save" onClick={save}>
              저장
            </button>
          </div>
        </div>
      ) : (
        <div className="rtn-q-btns">
          <button className="rtn-q-shuffle" onClick={next}>
            다른 질문 보기 ↻
          </button>
          <button className="rtn-q-reply" onClick={() => setWriting(true)}>
            {answeredToday ? "또 대답하기 ✎" : "대답하기 ✎"}
          </button>
        </div>
      )}

      {answeredToday && !writing && (
        <p className="rtn-q-done">오늘 이 질문에 답했어요 ✓ (모아보기에서 볼 수 있어요)</p>
      )}
    </section>
  );
}

/* ───────────────────────── 다예 사진보기 ───────────────────────── */

function Photos({ onBack, photos }: { onBack: () => void; photos: string[] }) {
  return (
    <div className="rtn-photos">
      <div className="rtn-flow-bar">
        <button className="rtn-iconbtn" onClick={onBack} aria-label="달력으로">
          ‹
        </button>
        <b>다예 사진보기</b>
        <span style={{ width: 40 }} />
      </div>
      {photos.length === 0 && (
        <p className="rtn-arc-empty">아직 사진이 없어요.</p>
      )}
      <div className="rtn-photo-grid">
        {photos.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt={`사진 ${i + 1}`}
            loading="lazy"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── 캘린더 대시보드 ───────────────────────── */

function Calendar({
  onPick,
  onArchive,
  onPhotos,
  onManage,
}: {
  onPick: (date: string) => void;
  onArchive: () => void;
  onPhotos: () => void;
  onManage: () => void;
}) {
  const { days, customItems } = useRtn();
  const today = new Date(ymd(new Date()) + "T00:00");
  const todayStr = ymd(today);
  const [cur, setCur] = useState({ y: today.getFullYear(), m: today.getMonth() });

  // 진행률 계산 대상 = 내장 체크 항목 + 사용자가 추가한 항목
  const checkKeys = useMemo(
    () => [...ALL_CHECK_KEYS, ...customItems.map((c) => c.id)],
    [customItems]
  );

  const cells = useMemo(() => {
    const first = new Date(cur.y, cur.m, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(cur.y, cur.m + 1, 0).getDate();
    const out: (string | null)[] = [];
    for (let p = 0; p < startPad; p++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) out.push(ymd(new Date(cur.y, cur.m, d)));
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [cur]);

  // 이번 달 기록한 날 수 + 오늘 기준 연속 기록
  const recordedThisMonth = cells.filter(
    (c) => c && days[c] && dayPct(days[c], checkKeys) > 0
  ).length;
  let streak = 0;
  for (let k = 0; ; k++) {
    const d = ymd(addDays(today, -k));
    if (days[d] && dayPct(days[d], checkKeys) > 0) streak++;
    else break;
  }

  const prevMonth = () =>
    setCur(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }));
  const nextMonth = () =>
    setCur(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }));
  const isFutureMonth = cur.y > today.getFullYear() || (cur.y === today.getFullYear() && cur.m >= today.getMonth());

  return (
    <div className="rtn-cal">
      <QuestionCard />

      <div className="rtn-cal-stats">
        <div className="rtn-stat">
          <b>{streak}</b>
          <span>연속 기록</span>
        </div>
        <div className="rtn-stat">
          <b>{recordedThisMonth}</b>
          <span>이번 달 기록</span>
        </div>
        <button className="rtn-today-btn" onClick={() => onPick(todayStr)}>
          오늘 기록하기 →
        </button>
      </div>

      <div className="rtn-nav-row">
        <button onClick={onArchive}>📖 기록 모아보기</button>
        <button onClick={onPhotos}>📷 다예 사진보기</button>
        <button onClick={onManage}>➕ 루틴 추가</button>
      </div>

      <div className="rtn-cal-head">
        <button className="rtn-iconbtn" onClick={prevMonth} aria-label="이전 달">
          ‹
        </button>
        <b>
          {cur.y}년 {cur.m + 1}월
        </b>
        <button
          className="rtn-iconbtn"
          onClick={nextMonth}
          disabled={isFutureMonth}
          aria-label="다음 달"
        >
          ›
        </button>
      </div>

      <div className="rtn-cal-weekdays">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className="rtn-cal-grid">
        {cells.map((c, idx) => {
          if (!c) return <span key={idx} className="rtn-cal-cell empty" />;
          const rec = days[c];
          const pct = dayPct(rec, checkKeys);
          const future = c > todayStr;
          const isToday = c === todayStr;
          const dnum = Number(c.slice(8, 10));
          const hasTodo = rec && rec.todos && rec.todos.length > 0;
          return (
            <button
              key={c}
              className={`rtn-cal-cell${isToday ? " today" : ""}${future ? " future" : ""}`}
              disabled={future}
              onClick={() => onPick(c)}
              style={
                pct > 0
                  ? { background: `rgba(44,122,63,${0.12 + (pct / 100) * 0.5})` }
                  : undefined
              }
            >
              <i>{dnum}</i>
              {pct >= 100 && <em className="rtn-cal-done">✓</em>}
              {hasTodo && pct < 100 && <em className="rtn-cal-dot" />}
            </button>
          );
        })}
      </div>

      <WeightChart days={days} />
    </div>
  );
}

/* ───────────────────────── 몸무게 선그래프 ───────────────────────── */

function WeightChart({ days }: { days: Record<string, RtnDay> }) {
  const points = useMemo(
    () =>
      Object.values(days)
        .filter((d) => Number(d.nums?.weight) > 0)
        .map((d) => ({ date: d.date, w: Number(d.nums.weight) }))
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .slice(-30),
    [days]
  );

  return (
    <section className="rtn-card rtn-section">
      <h2 className="rtn-section-title">
        <span>⚖️</span>몸무게 변화
      </h2>
      {points.length < 2 ? (
        <p className="rtn-chart-empty">몸무게를 2일 이상 기록하면 변화 그래프가 보여요.</p>
      ) : (
        (() => {
          const W = 320,
            H = 150,
            padX = 30,
            padT = 24,
            padB = 22;
          const ws = points.map((p) => p.w);
          const min = Math.min(...ws);
          const max = Math.max(...ws);
          const span = max - min || 1;
          const X = (i: number) =>
            padX + (i / (points.length - 1)) * (W - padX * 2);
          const Y = (w: number) =>
            padT + (1 - (w - min) / span) * (H - padT - padB);
          const line = points.map((p, i) => `${X(i)},${Y(p.w)}`).join(" ");
          const area = `${X(0)},${H - padB} ${line} ${X(points.length - 1)},${H - padB}`;
          const last = points[points.length - 1];
          const first = points[0];
          const delta = Math.round((last.w - first.w) * 10) / 10;

          return (
            <>
              <div className="rtn-weight-head">
                <b>{last.w}kg</b>
                <span className={delta === 0 ? "" : delta < 0 ? "down" : "up"}>
                  {delta === 0
                    ? "변화 없음"
                    : `${delta > 0 ? "▲ +" : "▼ "}${Math.abs(delta)}kg (기록 시작 대비)`}
                </span>
              </div>
              <svg
                className="rtn-weight-svg"
                viewBox={`0 0 ${W} ${H}`}
                preserveAspectRatio="none"
                role="img"
                aria-label="몸무게 변화 그래프"
              >
                <defs>
                  <linearGradient id="wfill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <text x={padX - 6} y={Y(max) + 4} className="rtn-waxis" textAnchor="end">
                  {max}
                </text>
                <text x={padX - 6} y={Y(min) + 4} className="rtn-waxis" textAnchor="end">
                  {min}
                </text>
                <polygon points={area} fill="url(#wfill)" />
                <polyline
                  points={line}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {points.map((p, i) => (
                  <circle
                    key={p.date}
                    cx={X(i)}
                    cy={Y(p.w)}
                    r={i === points.length - 1 ? 4 : 2.5}
                    fill={i === points.length - 1 ? "var(--accent)" : "var(--surface)"}
                    stroke="var(--accent)"
                    strokeWidth="2"
                  />
                ))}
                <text x={X(0)} y={H - 6} className="rtn-wxlabel" textAnchor="start">
                  {fmtMD(first.date)}
                </text>
                <text
                  x={X(points.length - 1)}
                  y={H - 6}
                  className="rtn-wxlabel"
                  textAnchor="end"
                >
                  {fmtMD(last.date)}
                </text>
              </svg>
            </>
          );
        })()
      )}
    </section>
  );
}

/* ───────────────────────── 모아보기 (기록 아카이브) ───────────────────────── */

function Archive({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (date: string) => void;
}) {
  const { days, removeAnswer } = useRtn();
  const [tab, setTab] = useState<"diary" | "done" | "qa">("diary");

  const sorted = useMemo(
    () => Object.values(days).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [days]
  );

  const diaryDays = sorted.filter((d) => d.morning_note || d.night_note);
  // 질문 답변: 날짜별 qa 를 펼쳐 최신순으로
  const qaItems = sorted.flatMap((d) =>
    d.qa.map((x) => ({ ...x, date: d.date }))
  );
  const doneDays = sorted.filter(
    (d) =>
      Object.values(d.checks).some(Boolean) ||
      d.todos.length > 0 ||
      Object.values(d.texts).some((v) => v) ||
      Number(d.nums?.weight) > 0
  );

  return (
    <div className="rtn-archive">
      <div className="rtn-flow-bar">
        <button className="rtn-iconbtn" onClick={onBack} aria-label="달력으로">
          ‹
        </button>
        <b>모아보기</b>
        <span style={{ width: 40 }} />
      </div>

      <div className="rtn-arc-tabs">
        <button
          className={tab === "diary" ? "on" : ""}
          onClick={() => setTab("diary")}
        >
          📖 일기 모아보기
        </button>
        <button
          className={tab === "done" ? "on" : ""}
          onClick={() => setTab("done")}
        >
          ✅ 한 일 모아보기
        </button>
        <button
          className={tab === "qa" ? "on" : ""}
          onClick={() => setTab("qa")}
        >
          💭 질문 답변
        </button>
      </div>

      {tab === "diary" &&
        (diaryDays.length === 0 ? (
          <p className="rtn-arc-empty">아직 작성한 일기가 없어요.</p>
        ) : (
          diaryDays.map((d) => {
            const mood = MOOD_MAP[d.mood];
            return (
              <section
                key={d.date}
                className="rtn-card rtn-arc-item"
                onClick={() => onPick(d.date)}
              >
                <div className="rtn-arc-date">
                  {fmtKDate(d.date)}
                  {mood && <span className="rtn-arc-emoji">{mood.emoji}</span>}
                </div>
                {d.morning_note && (
                  <p className="rtn-arc-note">
                    <b>아침</b> {d.morning_note}
                  </p>
                )}
                {d.night_note && (
                  <p className="rtn-arc-note">
                    <b>밤</b> {d.night_note}
                  </p>
                )}
              </section>
            );
          })
        ))}

      {tab === "qa" &&
        (qaItems.length === 0 ? (
          <p className="rtn-arc-empty">
            아직 답한 질문이 없어요. 대시보드의 &lsquo;오늘의 질문&rsquo;에서 대답해 보세요.
          </p>
        ) : (
          qaItems.map((x) => (
            <section key={x.id} className="rtn-card rtn-arc-item rtn-qa-item">
              <div className="rtn-qa-q">
                <span>Q.</span> {x.q}
              </div>
              <p className="rtn-qa-a">{x.a}</p>
              <div className="rtn-qa-foot">
                <span className="rtn-qa-date">{fmtKDate(x.date)}</span>
                <button
                  className="rtn-qa-del"
                  onClick={() => removeAnswer(x.date, x.id)}
                >
                  삭제
                </button>
              </div>
            </section>
          ))
        ))}

      {tab === "done" &&
        (doneDays.length === 0 ? (
          <p className="rtn-arc-empty">아직 기록한 활동이 없어요.</p>
        ) : (
          doneDays.map((d) => {
          const mood = MOOD_MAP[d.mood];
          const body = BODY_MAP[d.body];
          const doneChecks = [
            ...new Set(
              Object.keys(d.checks)
                .filter((k) => d.checks[k] && CHECK_LABELS[k])
                .map((k) => CHECK_LABELS[k])
            ),
          ];
          const weight = Number(d.nums?.weight) > 0 ? d.nums.weight : null;
          const brunch = d.texts["brunch_menu"];
          const dinner = d.texts["dinner_menu"];
          return (
            <section
              key={d.date}
              className="rtn-card rtn-arc-item"
              onClick={() => onPick(d.date)}
            >
              <div className="rtn-arc-date">
                {fmtKDate(d.date)}
                <span className="rtn-arc-emoji">
                  {mood && mood.emoji}
                  {body && body.emoji}
                </span>
                {weight && <em className="rtn-arc-weight">{weight}kg</em>}
              </div>
              {doneChecks.length > 0 && (
                <div className="rtn-arc-tags">
                  {doneChecks.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              )}
              {(brunch || dinner) && (
                <p className="rtn-arc-menu">
                  🍚 {[brunch && `아점 ${brunch}`, dinner && `저녁 ${dinner}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              {d.todos.length > 0 && (
                <ul className="rtn-arc-todos">
                  {d.todos.map((t) => (
                    <li key={t.id} className={t.done ? "done" : ""}>
                      {t.done ? "✓" : "○"} {t.text}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })
        ))}
    </div>
  );
}

/* ───────────────────────── 루틴 추가/관리 ───────────────────────── */

function Manage({ onBack }: { onBack: () => void }) {
  const { customItems, addItem, removeItem } = useRtn();
  const [label, setLabel] = useState("");
  const [section, setSection] = useState(CHECK_SECTIONS[0].id);

  const submit = () => {
    if (!label.trim()) return;
    addItem(label, section);
    setLabel("");
  };

  return (
    <div className="rtn-manage">
      <div className="rtn-flow-bar">
        <button className="rtn-iconbtn" onClick={onBack} aria-label="달력으로">
          ‹
        </button>
        <b>루틴 추가</b>
        <span style={{ width: 40 }} />
      </div>

      <section className="rtn-card">
        <label className="rtn-mng-field">
          <span className="rtn-mng-label">루틴 항목</span>
          <input
            className="rtn-mng-input"
            value={label}
            placeholder="예: 물 2L 마시기"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </label>

        <div className="rtn-mng-field">
          <span className="rtn-mng-label">언제 할까요?</span>
          <div className="rtn-mng-sections">
            {CHECK_SECTIONS.map((s) => (
              <button
                key={s.id}
                className={`rtn-mng-sec${section === s.id ? " on" : ""}`}
                onClick={() => setSection(s.id)}
              >
                {s.emoji} {s.label}
              </button>
            ))}
          </div>
        </div>

        <button className="rtn-mng-add" onClick={submit}>
          루틴에 추가하기
        </button>
      </section>

      <h3 className="rtn-mng-listtitle">내가 추가한 루틴</h3>
      {customItems.length === 0 ? (
        <p className="rtn-arc-empty">아직 직접 추가한 루틴이 없어요.</p>
      ) : (
        CHECK_SECTIONS.map((sec) => {
          const items = customItems.filter((c) => c.section === sec.id);
          if (items.length === 0) return null;
          return (
            <section key={sec.id} className="rtn-card rtn-mng-group">
              <div className="rtn-mng-group-title">
                {sec.emoji} {sec.label}
              </div>
              {items.map((it) => (
                <div key={it.id} className="rtn-mng-item">
                  <span>{it.label}</span>
                  <button
                    className="rtn-mng-del"
                    onClick={() => removeItem(it.id)}
                    aria-label="삭제"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </section>
          );
        })
      )}
    </div>
  );
}

/* ───────────────────────── 다예 재활 대시보드 ───────────────────────── */

function DayeDashboard() {
  const {
    days,
    getDay,
    customItems,
    addItem,
    removeItem,
    toggleCheck,
    setNum,
    setField,
    readOnly,
  } = useRtn();
  const today = ymd(new Date());
  const [date, setDate] = useState(today);
  const [manage, setManage] = useState(false);
  const [draft, setDraft] = useState("");
  const day = getDay(date);

  const items = customItems;
  const careKeys = DAYE_CARE.map((c) => c.key);
  const doneOf = (rec: RtnDay | undefined) =>
    rec
      ? items.filter((i) => rec.checks[i.id]).length +
        careKeys.filter((k) => rec.checks[k]).length
      : 0;
  const total = items.length + careKeys.length;
  const done = doneOf(day);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const dday = daysBetween(today, DAYE_REHAB_TARGET);

  // 재활 N일째 (오늘부터 거슬러 하나라도 체크한 날 연속)
  let streak = 0;
  for (let k = 0; ; k++) {
    const rec = days[ymd(addDays(new Date(today + "T00:00"), -k))];
    if (rec && doneOf(rec) > 0) streak++;
    else break;
  }

  const recent = [];
  for (let i = 13; i >= 0; i--) {
    const d = ymd(addDays(new Date(today + "T00:00"), -i));
    const dn = doneOf(days[d]);
    recent.push({ date: d, pct: total ? Math.round((dn / total) * 100) : 0 });
  }

  const addExercise = () => {
    const t = draft.trim();
    if (!t) return;
    addItem(t, "rehab");
    setDraft("");
  };
  const startWithSuggestions = () =>
    DAYE_REHAB_SUGGESTIONS.forEach((s) => addItem(s, "rehab"));

  const pain = day.nums.pain || 0;

  return (
    <div className="rtn-daye">
      <section className="rtn-card rtn-dday">
        <div className="rtn-dday-main">
          <span className="rtn-dday-label">🩹 전방십자인대 재활</span>
          <b className="rtn-dday-num">{dday >= 0 ? `D-${dday}` : `D+${-dday}`}</b>
          <span className="rtn-dday-sub">
            {fmtKDate(DAYE_REHAB_TARGET)}까지 · 재활 {streak}일째
          </span>
        </div>
        <div className="rtn-ring" style={{ "--p": pct } as React.CSSProperties}>
          <span>{pct}%</span>
        </div>
      </section>

      <div className="rtn-card rtn-datenav">
        <button onClick={() => setDate(ymd(addDays(new Date(date + "T00:00"), -1)))}>
          ‹
        </button>
        <div className="rtn-date">
          <b>{fmtKDate(date)}</b>
          {date !== today && (
            <button className="rtn-today" onClick={() => setDate(today)}>
              오늘로
            </button>
          )}
        </div>
        <button
          onClick={() => setDate(ymd(addDays(new Date(date + "T00:00"), 1)))}
          disabled={date >= today}
        >
          ›
        </button>
      </div>

      <section className="rtn-card rtn-section">
        <h2 className="rtn-section-title">
          <span>💪</span>오늘의 재활 운동
        </h2>
        {items.length === 0 ? (
          <div className="rtn-suggest">
            <p className="rtn-suggest-lead">추천 재활 운동으로 시작해볼까요?</p>
            <ul className="rtn-suggest-list">
              {DAYE_REHAB_SUGGESTIONS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            {!readOnly && (
              <button className="rtn-mng-add" onClick={startWithSuggestions}>
                이 운동들로 시작하기
              </button>
            )}
            <p className="rtn-suggest-note">
              ⚠️ 실제 운동·강도·시기는 담당 의사·물리치료사 지시를 우선하세요. 추가한 뒤
              자유롭게 수정·삭제할 수 있어요.
            </p>
          </div>
        ) : (
          <>
            <div className="rtn-items">
              {items.map((it) => {
                const on = !!day.checks[it.id];
                return (
                  <div key={it.id} className="rtn-item rtn-daye-item">
                    <button
                      className={`rtn-check${on ? " on" : ""}`}
                      onClick={() => toggleCheck(date, it.id)}
                    >
                      <span className="rtn-box">{on ? "✓" : ""}</span>
                      <span className="rtn-check-label">{it.label}</span>
                    </button>
                    {manage && !readOnly && (
                      <button
                        className="rtn-mng-del"
                        onClick={() => removeItem(it.id)}
                        aria-label="삭제"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {!readOnly && (
              <div className="rtn-daye-add">
                <div className="rtn-todo-add">
                  <input
                    value={draft}
                    placeholder="운동 추가 (예: 스텝업)"
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addExercise()}
                  />
                  <button onClick={addExercise}>추가</button>
                </div>
                <button
                  className="rtn-daye-managebtn"
                  onClick={() => setManage((m) => !m)}
                >
                  {manage ? "완료" : "운동 삭제/정리"}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <section className="rtn-card rtn-section">
        <h2 className="rtn-section-title">
          <span>🩹</span>오늘 케어
        </h2>
        <div className="rtn-items">
          {DAYE_CARE.map((c) => {
            const on = !!day.checks[c.key];
            return (
              <button
                key={c.key}
                className={`rtn-check${on ? " on" : ""}`}
                onClick={() => toggleCheck(date, c.key)}
              >
                <span className="rtn-box">{on ? "✓" : ""}</span>
                <span className="rtn-check-label">{c.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rtn-card rtn-section">
        <h2 className="rtn-section-title">
          <span>⚖️</span>오늘 몸무게
        </h2>
        <label className="rtn-field">
          <span className="rtn-field-label">몸무게</span>
          <span className="rtn-numfield">
            <input
              type="number"
              min={0}
              step="0.1"
              inputMode="decimal"
              placeholder="0"
              value={day.nums.weight ? String(day.nums.weight) : ""}
              onChange={(e) => setNum(date, "weight", Number(e.target.value) || 0)}
            />
            <i>kg</i>
          </span>
        </label>
      </section>

      <WeightChart days={days} />

      <section className="rtn-card rtn-section">
        <h2 className="rtn-section-title">
          <span>🌡️</span>오늘 통증 · 메모
        </h2>
        <div className="rtn-pain">
          <span className="rtn-pain-label">통증 정도</span>
          <div className="rtn-pain-scale">
            {Array.from({ length: 11 }, (_, n) => (
              <button
                key={n}
                className={`rtn-pain-dot${pain === n ? " on" : ""}`}
                onClick={() => setNum(date, "pain", n)}
              >
                {n}
              </button>
            ))}
          </div>
          <i className="rtn-pain-hint">0 없음 · 10 심함</i>
        </div>
        <textarea
          className="rtn-note"
          placeholder="오늘 재활은 어땠나요? 몸 상태·특이사항 등"
          value={day.night_note}
          onChange={(e) => setField(date, "night_note", e.target.value)}
        />
      </section>

      <section className="rtn-card rtn-section">
        <h2 className="rtn-section-title">
          <span>📅</span>최근 2주
        </h2>
        <div className="rtn-strip">
          {recent.map((r) => {
            const d = new Date(r.date + "T00:00");
            return (
              <button
                key={r.date}
                className={`rtn-strip-day${r.date === date ? " sel" : ""}`}
                onClick={() => setDate(r.date)}
              >
                <span className="rtn-strip-bar">
                  <span style={{ height: `${Math.max(r.pct, 4)}%` }} />
                </span>
                <i>{d.getDate()}</i>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ───────────────────────── 신원 선택 ───────────────────────── */

function IdentityPicker() {
  const { setMe } = useRtn();
  return (
    <div className="rtn-identity">
      <div className="rtn-identity-emoji">👋</div>
      <h2>안녕하세요!</h2>
      <p>이 대시보드를 지금 보는 사람은 누구인가요?</p>
      <div className="rtn-identity-btns">
        {PERSONS.map((p) => (
          <button key={p.id} onClick={() => setMe(p.id)}>
            <span>{p.emoji}</span>
            {p.label}
          </button>
        ))}
      </div>
      <span className="rtn-identity-note">
        내 기록만 수정할 수 있고, 상대 기록은 볼 수 있어요.
      </span>
    </div>
  );
}

/* ───────────────────────── 앱 셸 ───────────────────────── */

function AppInner({ photos }: { photos: string[] }) {
  const { loading, error, toastMsg, viewPerson, setViewPerson, me, setMe, readOnly } =
    useRtn();
  const [date, setDate] = useState<string | null>(null);
  const [mode, setMode] = useState<"flow" | "overview">("flow");
  const [home, setHome] = useState<
    "calendar" | "archive" | "photos" | "manage"
  >("calendar");

  // 사람을 바꾸면 은아 대시보드는 첫 화면으로
  useEffect(() => {
    setDate(null);
    setHome("calendar");
  }, [viewPerson]);

  const openDay = (d: string) => {
    setMode("flow");
    setDate(d);
  };

  const meName = PERSONS.find((p) => p.id === me)?.label;

  return (
    <div className="rtn-wrap">
      <header className="rtn-top">
        <div className="rtn-persons">
          {PERSONS.map((p) => (
            <button
              key={p.id}
              className={`rtn-person${viewPerson === p.id ? " on" : ""}`}
              onClick={() => setViewPerson(p.id)}
            >
              {p.emoji} {p.label}
              {me === p.id && <em className="rtn-person-me">나</em>}
            </button>
          ))}
        </div>
        <div className={`rtn-sync${loading ? "" : " live"}`}>
          <span className="rtn-dot" />
          {loading ? "연결 중" : error ? "오류" : "저장됨"}
        </div>
      </header>

      <main className="rtn-main">
        {error && (
          <div className="rtn-card rtn-error">
            <b>기록을 불러오지 못했어요.</b>
            <div>
              Supabase 테이블이 아직 없을 수 있어요. <code>supabase/schema.sql</code> 을
              실행한 뒤 새로고침하세요. ({error})
            </div>
          </div>
        )}

        {me === null ? (
          <IdentityPicker />
        ) : (
          <>
            {readOnly && (
              <div className="rtn-readonly">
                👀 {PERSONS.find((p) => p.id === viewPerson)?.label}님 기록을 보는
                중이에요 (보기 전용)
              </div>
            )}

            {viewPerson === "daye" ? (
              <DayeDashboard />
            ) : date !== null ? (
              mode === "flow" ? (
                <DayFlow
                  date={date}
                  onBack={() => setDate(null)}
                  onOverview={() => setMode("overview")}
                />
              ) : (
                <DayOverview
                  date={date}
                  onBack={() => setDate(null)}
                  onFlow={() => setMode("flow")}
                />
              )
            ) : home === "archive" ? (
              <Archive onBack={() => setHome("calendar")} onPick={openDay} />
            ) : home === "photos" ? (
              <Photos onBack={() => setHome("calendar")} photos={photos} />
            ) : home === "manage" ? (
              <Manage onBack={() => setHome("calendar")} />
            ) : (
              <Calendar
                onPick={openDay}
                onArchive={() => setHome("archive")}
                onPhotos={() => setHome("photos")}
                onManage={() => setHome("manage")}
              />
            )}

            {meName && (
              <button
                className="rtn-me-switch"
                onClick={() => setMe(me === "euna" ? "daye" : "euna")}
              >
                나: {meName} · 바꾸기
              </button>
            )}
          </>
        )}
      </main>

      <div id="toast" className={toastMsg ? "show" : ""}>
        {toastMsg}
      </div>
    </div>
  );
}

export default function RoutineApp({ photos = [] }: { photos?: string[] }) {
  return (
    <RtnStoreProvider>
      <AppInner photos={photos} />
    </RtnStoreProvider>
  );
}
