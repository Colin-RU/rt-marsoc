# Галерея и учебные материалы RT

Справочная копия конфигурации для нового проекта. В рабочем проекте настройка уже выполнена. Для работы нужны закрытая схема private, таблица ограничений и секреты в Vault из [основной схемы](schema.md). В Storage используется закрытое хранилище `rt-community` с ограничением в 24 МиБ и типами image/png, image/jpeg, image/webp, video/mp4 и video/webm.

Пакет глав, планов занятий и тестов хранится в поле `payload` записи `rt` таблицы `private.course_library`. В объекте используются ключи `guide`, `training` и `tests`. Изображения хранятся в `rt-community/library-v1`. Действие `library` проверяет членство в Discord и возвращает материалы с временными ссылками. Действие `logout` завершает сеанс.

```sql
create table private.course_library(
  id text primary key check (id = 'rt'),
  payload jsonb not null check (jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now()
);
alter table private.course_library enable row level security;
revoke all on private.course_library from public, anon, authenticated;
create table private.gallery_codes(
 uid text primary key, sid uuid unique not null, digest text not null, expires timestamptz not null, attempts smallint not null default 0
);
create table private.gallery_sessions (
 digest text primary key, uid text not null, expires timestamptz not null
);
create table private.media(
 id uuid primary key default gen_random_uuid(), uid text not null, title text not null check(length(title) between 2 and 80),
 mime text not null, bytes integer not null check(bytes > 0 and bytes <= 25165824), path text unique not null,
 status text not null check(status in ('uploading','pending','approved','rejected','deleted')),
 created_at timestamptz not null default now(), reviewed_at timestamptz, reviewer text,
 notice_id text, notice_state text, purged boolean not null default false
);
alter table private.gallery_codes enable row level security;
alter table private.gallery_sessions enable row level security;
alter table private.media enable row level security;
revoke all on private.media,private.gallery_codes,private.gallery_sessions from public, anon, authenticated;
create index media_by_owner on private.media(uid,created_at desc);
create index media_visibility on private.media(status,reviewed_at desc);
create index gallery_sessions_owner on private.gallery_sessions(uid);
select cron.schedule('rt-media-sync','* * * * *',$$
 select net.http_post(
 url:='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/gallery/sync',
 headers:=jsonb_build_object('Content-Type','application/json','x-rt-cron',(select decrypted_secret from vault.decrypted_secrets where name='recruit-cron')),
 body:='{}'::jsonb,timeout_milliseconds:=45000)
 where exists(select 1 from private.media where
 (status='uploading' and created_at<now()-interval '15 minutes') or
 (status<>'uploading' and (notice_state is distinct from status or (not purged and status in ('deleted','rejected')))))
$$);
select cron.schedule('rt-media-clean','14 * * * *',$$
 delete from private.gallery_codes where expires<now();
 delete from private.gallery_sessions where expires<now();
 delete from private.media where status in ('rejected','deleted') and purged and created_at<now()-interval '30 days';
$$);
```
