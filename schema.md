# Структура базы RT MARSOC

Справочная копия структуры и расписания на момент запуска. В рабочем проекте схема уже создана. Повторный запуск в той же базе приведёт к конфликтам. В новой базе меняют адрес функции и отдельно вносят ключ бота в Vault. Перед включением очереди проверяют проект назначения и права бота.

## Закрытые таблицы и служебные секреты

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.forms (
 id uuid primary key default gen_random_uuid(), uid text not null check (uid ~ '^[0-9]{17,20}$'),
 nick text not null, experience text not null, about text not null, schedule text not null,
 status text not null default 'pending' check(status in ('pending','approving','approved','rejected')),
 created_at timestamptz not null default now(), submitted_at timestamptz not null default now(), message_id text, reviewer text, decided_at timestamptz,
 review_checked_at timestamptz, review_lock_until timestamptz, review_token uuid, review_state jsonb NOT NULL DEFAULT '{}'::jsonb
);
create unique index forms_single on private.forms(uid) where status in ('pending','approving');
create index forms_queue on private.forms(status,review_checked_at);
create table private.challenges(id uuid primary key default gen_random_uuid(), uid text not null unique, digest text not null, expires timestamptz not null, attempts int not null default 0, created_at timestamptz not null default now());
create table private.throttle(k text primary key, n int not null default 1, until_at timestamptz not null);
alter table private.forms enable row level security;
alter table private.challenges enable row level security;
alter table private.throttle enable row level security;
revoke all on all tables in schema private from public,anon,authenticated;
select vault.create_secret(encode(extensions.gen_random_bytes(48),'hex'),'recruit-cron');
select vault.create_secret(encode(extensions.gen_random_bytes(48),'hex'),'recruit-pepper');
```

## Обработка заявок и сроки хранения

```sql
create or replace function private.run_recruit_queue() returns bigint language sql set search_path='' as $$
 select net.http_post(
 url:='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/recruit/queue',
 headers:=jsonb_build_object('Content-Type','application/json','x-rt-cron',(select decrypted_secret from vault.decrypted_secrets where name='recruit-cron')),
 body:='{}'::jsonb,timeout_milliseconds:=55000)
$$;
revoke all on function private.run_recruit_queue() from public,anon,authenticated;
select cron.schedule('rt-recruit-check','10 seconds',$$
 select private.run_recruit_queue() where exists (select 1 from private.forms where status in ('pending','approving') or (status in ('approved','rejected') and review_state->>'closed'='false'))
$$);
select cron.schedule('rt-recruit-retention','21 * * * *',$$
 delete from private.challenges where expires<now();
 delete from private.throttle where until_at<now();
 delete from private.forms where status in ('approved','rejected') and decided_at < now()-interval '30 days';
$$);
select private.run_recruit_queue() as run_id;
```
