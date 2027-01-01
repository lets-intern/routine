// /trip 여행 계획 데이터 타입 (supabase trips / trip_items 와 1:1)

export type Trip = {
  id: string;
  title: string;
  subtitle: string;
  when_label: string;
  with_who: string;
  emoji: string;
  status: string;
  category: string; // 장거리 / 단거리 / ''
  sort: number;
};

export type TripItemKind = "wish" | "plan" | "todo" | "memory";

export type TripItem = {
  id: string;
  trip_id: string;
  kind: TripItemKind;
  grp: string; // 섹션/단계 묶음
  text: string;
  note: string; // 세부 메모
  author: string; // wish 작성자 (다예/은아)
  day_todo: string; // 상세 일정(날짜)별 그날 할일
  done: boolean;
  sort: number;
};

export const TRIP_STATUSES = ["가고 싶어", "계획 중", "다녀옴"];
