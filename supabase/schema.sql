-- 김은아 루틴 기록 스키마
-- 세일즈·마케팅과 분리된 "별도 Supabase 프로젝트" 에 실행하세요.
-- Supabase 대시보드 → SQL Editor 에 붙여넣고 실행.

-- 사람(person)+날짜(date) 가 기본키 → 은아/다예 두 사람의 기록을 한 테이블에 분리 저장.
create table if not exists public.rtn_days (
  person text not null default 'euna',         -- 'euna'(은아) / 'daye'(다예)
  date date not null,                          -- 기록 날짜 (YYYY-MM-DD)
  checks jsonb not null default '{}'::jsonb,    -- 체크리스트 토글 { "walk": true, ... }
  times  jsonb not null default '{}'::jsonb,    -- 시각 입력 { "wake": "07:30", "sleep": "23:10" }
  nums   jsonb not null default '{}'::jsonb,    -- 숫자 입력 { "bike_min": 30 }
  texts  jsonb not null default '{}'::jsonb,    -- 메뉴 등 자유 입력 { "brunch_menu": "샐러드" }
  todos  jsonb not null default '[]'::jsonb,    -- 오늘의 투두 [{ "id", "text", "done" }]
  qa     jsonb not null default '[]'::jsonb,    -- 오늘의 질문 답변 [{ "id", "q", "a" }]
  mood   text not null default '',              -- 기분 선택 (great/good/ok/down/bad)
  body   text not null default '',              -- 몸 컨디션 (light/normal/heavy/sick)
  morning_note text not null default '',        -- 아침 글쓰기
  night_note   text not null default '',        -- 자기 전 짧은 일기 / (다예) 오늘 메모
  created_at timestamptz not null default now(),
  primary key (person, date)
);

-- 이미 만든 테이블에도 새 컬럼을 안전하게 추가 (이 파일은 몇 번을 재실행해도 OK).
alter table public.rtn_days add column if not exists body         text not null default '';
alter table public.rtn_days add column if not exists morning_note text not null default '';
alter table public.rtn_days add column if not exists night_note   text not null default '';
alter table public.rtn_days add column if not exists texts        jsonb not null default '{}'::jsonb;
alter table public.rtn_days add column if not exists todos        jsonb not null default '[]'::jsonb;
alter table public.rtn_days add column if not exists qa           jsonb not null default '[]'::jsonb;

-- 기존 테이블(단일 사용자)을 2인용으로 전환: person 컬럼 추가 + 기본키를 (person, date) 로 변경.
alter table public.rtn_days add column if not exists person text not null default 'euna';
do $$ begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.rtn_days'::regclass and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (date)'
  ) then
    alter table public.rtn_days drop constraint rtn_days_pkey;
    alter table public.rtn_days add primary key (person, date);
  end if;
end $$;

-- 사용자가 직접 추가한 루틴 항목 (대시보드의 '루틴 추가' 버튼) — person 별로 분리
create table if not exists public.rtn_items (
  id uuid primary key default gen_random_uuid(),
  person  text not null default 'euna',        -- 'euna' / 'daye'
  label   text not null default '',
  section text not null default 'morning',   -- (은아) morning/day/... / (다예) rehab
  sort    int  not null default 0,
  created_at timestamptz not null default now()
);
alter table public.rtn_items add column if not exists person text not null default 'euna';
alter table public.rtn_items enable row level security;
drop policy if exists "anon all rtn_items" on public.rtn_items;
create policy "anon all rtn_items" on public.rtn_items for all using (true) with check (true);

-- RLS: 익명(anon) 키로 전체 접근 허용 (한 사람용 개인 도구).
alter table public.rtn_days enable row level security;
drop policy if exists "anon all rtn_days" on public.rtn_days;
create policy "anon all rtn_days" on public.rtn_days for all using (true) with check (true);
