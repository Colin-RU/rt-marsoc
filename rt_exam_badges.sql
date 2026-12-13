create table private.rt_exam_catalog (
  id text primary key check(id='rt'),
  catalog jsonb not null check(jsonb_array_length(catalog)=7),
  guide jsonb not null check(jsonb_array_length(guide)=7),
  illustrations jsonb not null default '{}'::jsonb
);
alter table private.rt_quiz_results add column exam_version integer not null default 1,
  add column submission_hash text;
create table private.rt_quiz_badges (
  uid text not null,
  chapter_id text not null check(chapter_id in ('unit-info','lore','reports','movement','cqb','transport','acre')),
  attempt_id uuid not null,
  role_id text not null check(role_id ~ '^[0-9]{17,20}$'),
  granted_at timestamptz,
  attempts integer not null default 0,
  retry_at timestamptz not null default now(),
  primary key (uid,chapter_id),
  foreign key (uid,attempt_id) references private.rt_quiz_results(uid,attempt_id) on delete cascade
);
create index rt_quiz_badge_retry on private.rt_quiz_badges (retry_at) where granted_at is null;
create index rt_quiz_badge_attempt on private.rt_quiz_badges (uid,attempt_id);
alter table private.rt_exam_catalog enable row level security;
alter table private.rt_quiz_badges enable row level security;
revoke all on private.rt_exam_catalog,private.rt_quiz_badges from public,anon,authenticated;
select cron.schedule('rt-quiz-badges','* * * * *',$job$
  select net.http_post(
    url:='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/gallery/sync',
    headers:=jsonb_build_object('Content-Type','application/json','x-rt-cron',(select decrypted_secret from vault.decrypted_secrets where name='recruit-cron')),
    body:='{}'::jsonb,timeout_milliseconds:=45000
  ) where exists(select 1 from private.rt_quiz_badges where granted_at is null and retry_at<=now())
$job$);
