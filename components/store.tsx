"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createClient } from "@/utils/supabase/client";
import type { CustomItem, RtnDay, RtnTextField, Todo } from "@/lib/types";
import { emptyDay } from "@/lib/types";
import { uid } from "@/lib/utils";

type DaysMap = Record<string, RtnDay>; // date -> 기록
type ByPerson<T> = Record<string, T>; // person -> ...

type Store = {
  loading: boolean;
  error: string | null;
  toastMsg: string;

  // 사람 전환 / 신원
  viewPerson: string; // 지금 보고 있는 사람 (euna/daye)
  setViewPerson: (p: string) => void;
  me: string | null; // 이 기기의 주인 (localStorage)
  setMe: (p: string) => void;
  readOnly: boolean; // 남의 대시보드를 볼 때 true

  days: DaysMap; // 현재 보는 사람의 날짜별 기록
  customItems: CustomItem[]; // 현재 보는 사람이 추가한 항목
  addItem: (label: string, section: string) => Promise<void>;
  removeItem: (id: string) => void;
  getDay: (date: string) => RtnDay;
  toggleCheck: (date: string, key: string) => void;
  setTime: (date: string, key: string, value: string) => void;
  setNum: (date: string, key: string, value: number) => void;
  setText: (date: string, key: string, value: string) => void;
  setChoice: (date: string, field: "mood" | "body", value: string) => void;
  setField: (date: string, field: RtnTextField, value: string) => void;
  addTodo: (date: string, text: string) => void;
  toggleTodo: (date: string, id: string) => void;
  editTodo: (date: string, id: string, text: string) => void;
  removeTodo: (date: string, id: string) => void;
  addAnswer: (date: string, q: string, a: string) => void;
  removeAnswer: (date: string, id: string) => void;
};

const StoreContext = createContext<Store | null>(null);

export function useRtn() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useRtn must be used within RtnStoreProvider");
  return ctx;
}

const EMPTY_DAYS: DaysMap = {};
const EMPTY_ITEMS: CustomItem[] = [];

export function RtnStoreProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [daysByPerson, setDaysByPerson] = useState<ByPerson<DaysMap>>({});
  const [itemsByPerson, setItemsByPerson] = useState<ByPerson<CustomItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");

  const [viewPerson, setViewPerson] = useState("euna");
  const [me, setMeState] = useState<string | null>(null);

  // 이 기기의 주인 불러오기
  useEffect(() => {
    try {
      const saved = localStorage.getItem("rtn_me");
      if (saved) {
        setMeState(saved);
        setViewPerson(saved);
      }
    } catch {
      /* ignore */
    }
  }, []);
  const setMe = useCallback((p: string) => {
    setMeState(p);
    setViewPerson(p);
    try {
      localStorage.setItem("rtn_me", p);
    } catch {
      /* ignore */
    }
  }, []);

  const readOnly = me != null && me !== viewPerson;

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((m: string) => {
    setToastMsg(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1400);
  }, []);

  // 두 사람 기록 모두 불러와 person 별로 나눠 담기
  useEffect(() => {
    if (!supabase) {
      setError(
        "루틴 전용 Supabase가 아직 연결되지 않았어요. .env.local 에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 를 채워주세요."
      );
      setLoading(false);
      return;
    }
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from("rtn_days")
        .select("*")
        .order("date", { ascending: false });
      if (!alive) return;
      if (error) setError(error.message);
      const byP: ByPerson<DaysMap> = {};
      for (const r of (data as (RtnDay & { person?: string })[]) || []) {
        const p = r.person || "euna";
        (byP[p] ||= {})[r.date] = {
          date: r.date,
          checks: r.checks || {},
          times: r.times || {},
          nums: r.nums || {},
          texts: r.texts || {},
          todos: Array.isArray(r.todos) ? r.todos : [],
          qa: Array.isArray(r.qa) ? r.qa : [],
          mood: r.mood || "",
          body: r.body || "",
          morning_note: r.morning_note || "",
          night_note: r.night_note || "",
        };
      }
      setDaysByPerson(byP);
      setLoading(false);

      // 사용자가 추가한 항목 (테이블이 아직 없으면 조용히 빈 목록)
      const itemsRes = await supabase
        .from("rtn_items")
        .select("*")
        .order("created_at", { ascending: true });
      if (!alive) return;
      if (!itemsRes.error && itemsRes.data) {
        const byPI: ByPerson<CustomItem[]> = {};
        for (const r of itemsRes.data as (CustomItem & { person?: string })[]) {
          const p = r.person || "euna";
          (byPI[p] ||= []).push({ id: r.id, label: r.label, section: r.section });
        }
        setItemsByPerson(byPI);
      }
    })();
    return () => {
      alive = false;
    };
  }, [supabase]);

  const days = useMemo(
    () => daysByPerson[viewPerson] || EMPTY_DAYS,
    [daysByPerson, viewPerson]
  );
  const customItems = useMemo(
    () => itemsByPerson[viewPerson] || EMPTY_ITEMS,
    [itemsByPerson, viewPerson]
  );
  const getDay = useCallback(
    (date: string) => days[date] || emptyDay(date),
    [days]
  );

  // person+date 별 디바운스 업서트
  const dbTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const writeDb = useCallback(
    (person: string, row: RtnDay) => {
      if (!supabase) return;
      supabase
        .from("rtn_days")
        .upsert({ ...row, person }, { onConflict: "person,date" })
        .then(({ error }) => {
          if (error) showToast("저장 실패: " + error.message);
          else showToast("저장됨");
        });
    },
    [supabase, showToast]
  );
  const scheduleSave = useCallback(
    (person: string, row: RtnDay, debounce: boolean) => {
      if (!debounce) {
        writeDb(person, row);
        return;
      }
      const key = person + ":" + row.date;
      if (dbTimers.current[key]) clearTimeout(dbTimers.current[key]);
      dbTimers.current[key] = setTimeout(() => writeDb(person, row), 600);
    },
    [writeDb]
  );

  // 공통 변경 헬퍼 — 남의 대시보드(readOnly)에서는 아무것도 안 함
  const mutate = useCallback(
    (date: string, fn: (d: RtnDay) => RtnDay, debounce: boolean) => {
      if (readOnly) return;
      const person = viewPerson;
      setDaysByPerson((prev) => {
        const pdays = prev[person] || {};
        const cur = pdays[date] || emptyDay(date);
        const next = fn(cur);
        scheduleSave(person, next, debounce);
        return { ...prev, [person]: { ...pdays, [date]: next } };
      });
    },
    [scheduleSave, viewPerson, readOnly]
  );

  const addItem = useCallback(
    async (label: string, section: string) => {
      if (readOnly) return;
      const text = label.trim();
      if (!text) return;
      const person = viewPerson;
      const id = uid();
      setItemsByPerson((prev) => ({
        ...prev,
        [person]: [...(prev[person] || []), { id, label: text, section }],
      }));
      if (!supabase) return;
      const { error } = await supabase
        .from("rtn_items")
        .insert({ id, label: text, section, person });
      if (error) showToast("추가 실패: " + error.message);
      else showToast("추가됐어요");
    },
    [supabase, showToast, viewPerson, readOnly]
  );
  const removeItem = useCallback(
    (id: string) => {
      if (readOnly) return;
      const person = viewPerson;
      setItemsByPerson((prev) => ({
        ...prev,
        [person]: (prev[person] || []).filter((x) => x.id !== id),
      }));
      if (!supabase) return;
      supabase
        .from("rtn_items")
        .delete()
        .eq("id", id)
        .then(({ error }) => error && showToast("삭제 실패: " + error.message));
    },
    [supabase, showToast, viewPerson, readOnly]
  );

  const toggleCheck = useCallback(
    (date: string, key: string) =>
      mutate(
        date,
        (d) => ({ ...d, checks: { ...d.checks, [key]: !d.checks[key] } }),
        false
      ),
    [mutate]
  );
  const setTime = useCallback(
    (date: string, key: string, value: string) =>
      mutate(date, (d) => ({ ...d, times: { ...d.times, [key]: value } }), true),
    [mutate]
  );
  const setNum = useCallback(
    (date: string, key: string, value: number) =>
      mutate(date, (d) => ({ ...d, nums: { ...d.nums, [key]: value } }), true),
    [mutate]
  );
  const setText = useCallback(
    (date: string, key: string, value: string) =>
      mutate(date, (d) => ({ ...d, texts: { ...d.texts, [key]: value } }), true),
    [mutate]
  );
  const addTodo = useCallback(
    (date: string, text: string) =>
      mutate(
        date,
        (d) => ({ ...d, todos: [...d.todos, { id: uid(), text, done: false }] }),
        false
      ),
    [mutate]
  );
  const toggleTodo = useCallback(
    (date: string, id: string) =>
      mutate(
        date,
        (d) => ({
          ...d,
          todos: d.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
        }),
        false
      ),
    [mutate]
  );
  const editTodo = useCallback(
    (date: string, id: string, text: string) =>
      mutate(
        date,
        (d) => ({
          ...d,
          todos: d.todos.map((t) => (t.id === id ? { ...t, text } : t)),
        }),
        true
      ),
    [mutate]
  );
  const removeTodo = useCallback(
    (date: string, id: string) =>
      mutate(date, (d) => ({ ...d, todos: d.todos.filter((t) => t.id !== id) }), false),
    [mutate]
  );
  const addAnswer = useCallback(
    (date: string, q: string, a: string) =>
      mutate(date, (d) => ({ ...d, qa: [...d.qa, { id: uid(), q, a }] }), false),
    [mutate]
  );
  const removeAnswer = useCallback(
    (date: string, id: string) =>
      mutate(date, (d) => ({ ...d, qa: d.qa.filter((x) => x.id !== id) }), false),
    [mutate]
  );
  const setChoice = useCallback(
    (date: string, field: "mood" | "body", value: string) =>
      mutate(
        date,
        (d) => ({ ...d, [field]: d[field] === value ? "" : value }),
        false
      ),
    [mutate]
  );
  const setField = useCallback(
    (date: string, field: RtnTextField, value: string) =>
      mutate(date, (d) => ({ ...d, [field]: value }), true),
    [mutate]
  );

  const value: Store = {
    loading,
    error,
    toastMsg,
    viewPerson,
    setViewPerson,
    me,
    setMe,
    readOnly,
    days,
    customItems,
    addItem,
    removeItem,
    getDay,
    toggleCheck,
    setTime,
    setNum,
    setText,
    setChoice,
    setField,
    addTodo,
    toggleTodo,
    editTodo,
    removeTodo,
    addAnswer,
    removeAnswer,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
