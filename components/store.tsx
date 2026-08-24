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
import type { CustomItem, RtnDay, RtnTextField } from "@/lib/types";
import { emptyDay } from "@/lib/types";
import { uid } from "@/lib/utils";

type DaysMap = Record<string, RtnDay>; // date -> 기록

type Store = {
  person: string; // 이 대시보드의 주인 (euna/daye)
  loading: boolean;
  error: string | null;
  toastMsg: string;
  days: DaysMap;
  customItems: CustomItem[];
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

export function RtnStoreProvider({
  person,
  children,
}: {
  person: string;
  children: React.ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [days, setDays] = useState<DaysMap>({});
  const [customItems, setCustomItems] = useState<CustomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((m: string) => {
    setToastMsg(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1400);
  }, []);

  // 이 사람(person)의 기록만 불러오기
  useEffect(() => {
    if (!supabase) {
      setError(
        "Supabase가 아직 연결되지 않았어요. .env.local 에 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 를 채워주세요."
      );
      setLoading(false);
      return;
    }
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from("rtn_days")
        .select("*")
        .eq("person", person)
        .order("date", { ascending: false });
      if (!alive) return;
      if (error) setError(error.message);
      const map: DaysMap = {};
      for (const r of (data as RtnDay[]) || []) {
        map[r.date] = {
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
      setDays(map);
      setLoading(false);

      const itemsRes = await supabase
        .from("rtn_items")
        .select("*")
        .eq("person", person)
        .order("created_at", { ascending: true });
      if (!alive) return;
      if (!itemsRes.error && itemsRes.data) {
        setCustomItems(
          (itemsRes.data as CustomItem[]).map((r) => ({
            id: r.id,
            label: r.label,
            section: r.section,
          }))
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [supabase, person]);

  const getDay = useCallback(
    (date: string) => days[date] || emptyDay(date),
    [days]
  );

  const dbTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const writeDb = useCallback(
    (row: RtnDay) => {
      if (!supabase) return;
      supabase
        .from("rtn_days")
        .upsert({ ...row, person }, { onConflict: "person,date" })
        .then(({ error }) => {
          if (error) showToast("저장 실패: " + error.message);
          else showToast("저장됨");
        });
    },
    [supabase, showToast, person]
  );
  const scheduleSave = useCallback(
    (row: RtnDay, debounce: boolean) => {
      if (!debounce) {
        writeDb(row);
        return;
      }
      const key = row.date;
      if (dbTimers.current[key]) clearTimeout(dbTimers.current[key]);
      dbTimers.current[key] = setTimeout(() => writeDb(row), 600);
    },
    [writeDb]
  );

  const mutate = useCallback(
    (date: string, fn: (d: RtnDay) => RtnDay, debounce: boolean) => {
      setDays((prev) => {
        const cur = prev[date] || emptyDay(date);
        const next = fn(cur);
        scheduleSave(next, debounce);
        return { ...prev, [date]: next };
      });
    },
    [scheduleSave]
  );

  const addItem = useCallback(
    async (label: string, section: string) => {
      const text = label.trim();
      if (!text) return;
      const id = uid();
      setCustomItems((prev) => [...prev, { id, label: text, section }]);
      if (!supabase) return;
      const { error } = await supabase
        .from("rtn_items")
        .insert({ id, label: text, section, person });
      if (error) showToast("추가 실패: " + error.message);
      else showToast("추가됐어요");
    },
    [supabase, showToast, person]
  );
  const removeItem = useCallback(
    (id: string) => {
      setCustomItems((prev) => prev.filter((x) => x.id !== id));
      if (!supabase) return;
      supabase
        .from("rtn_items")
        .delete()
        .eq("id", id)
        .then(({ error }) => error && showToast("삭제 실패: " + error.message));
    },
    [supabase, showToast]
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
    person,
    loading,
    error,
    toastMsg,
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
