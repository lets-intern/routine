// /trip 여행 계획 데이터 타입 (supabase trips / trip_items 와 1:1)

export type Trip = {
  id: string;
  title: string;
  subtitle: string;
  when_label: string;
  with_who: string;
  emoji: string;
  status: string;
  sort: number;
};

export type TripItemKind = "plan" | "todo" | "memory";

export type TripItem = {
  id: string;
  trip_id: string;
  kind: TripItemKind;
  text: string;
  done: boolean;
  sort: number;
};

export const TRIP_STATUSES = ["가고 싶어", "계획 중", "다녀옴"];
