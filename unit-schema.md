# Доступ к сайту и разделы игроков

Применяется один раз после основной схемы и галереи, перед обновлением функций. В существующем проекте RT таблицы уже созданы.

```sql
begin;
create table private.rt_admissions (
 uid text primary key check (uid ~ '^[0-9]{17,20}$'),
 approved_at timestamptz not null
);
alter table private.rt_admissions enable row level security;
revoke all on private.rt_admissions from public,anon,authenticated;
create function private.rt_admission_changed() returns trigger
 language plpgsql security invoker set search_path = '' as $$
begin
 if new.status='approved' and new.reviewer is not null and new.reviewer<>new.uid and new.decided_at is not null then
  insert into private.rt_admissions(uid,approved_at) values(new.uid,new.decided_at)
   on conflict(uid) do update set approved_at=excluded.approved_at;
 elsif new.status in ('pending','approving','rejected') then
  delete from private.rt_admissions where uid=new.uid;
 end if;
 return new;
end;
$$;
revoke all on function private.rt_admission_changed() from public,anon,authenticated;
create trigger rt_admission_change after insert or update of status on private.forms
 for each row execute function private.rt_admission_changed();
insert into private.rt_admissions(uid,approved_at)
 select uid,decided_at from (select distinct on (uid) uid,decided_at,reviewer,status from private.forms order by uid, submitted_at desc) f
 where status='approved' and reviewer is not null and reviewer<>uid and decided_at is not null
 on conflict(uid) do nothing;
commit;

begin;
create table private.unit_entries (
 id uuid primary key default gen_random_uuid(),
 section text not null check (section in ('roster','awards','reports')),
 subject text not null check (subject ~ '^[0-9]{17,20}$'),
 content jsonb not null check (jsonb_typeof(content) = 'object'),
 version integer not null default 1 check (version>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 removed_at timestamptz
);
create unique index unit_one_assignment on private.unit_entries(subject) where section='roster' and removed_at is null;
create index unit_current on private.unit_entries(section,updated_at desc) where removed_at is null;
create table private.unit_events (
 id uuid primary key,
 entry_id uuid not null references private.unit_entries(id),
 version integer not null,
 actor text not null check (actor ~ '^[0-9]{17,20}$'),
 operation text not null check (operation in ('create','edit','delete')),
 notice jsonb not null,
 created_at timestamptz not null default now(),
 attempt integer not null default 0,
 retry_at timestamptz not null default now(),
 message_id text,
 unique (entry_id,version)
);
create index unit_waiting on private.unit_events(retry_at) where message_id is null;
alter table private.unit_entries enable row level security;
alter table private.unit_events enable row level security;
revoke all on private.unit_entries,private.unit_events from public,anon,authenticated;
commit;
```

После развёртывания gallery настройте повтор доставки уведомлений. Для другого проекта замените адрес функции.

```sql
select cron.schedule('rt-unit-notices','* * * * *',$$
 select net.http_post(
 url:='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/gallery/sync',
 headers:=jsonb_build_object('Content-Type','application/json','x-rt-cron',(select decrypted_secret from vault.decrypted_secrets where name='recruit-cron')),
 body:='{}'::jsonb,timeout_milliseconds:=45000)
 where exists(select 1 from private.unit_events where message_id is null and retry_at<=now())
$$);
```

## Результаты тестов

Применяется один раз перед публикацией функции `gallery` с модулем `quiz.ts`. В проекте RT применено в миграции `rt_roster_quiz_results`. Прямого доступа из браузера нет.

```sql
create table private.rt_quiz_results (
 uid text not null check (uid ~ '^[0-9]{17,20}$'),
 attempt_id uuid not null,
 chapter_id text not null check (length(chapter_id) between 1 and 100),
 title text not null check (length(title) between 1 and 300),
 score integer not null,
 total integer not null check (total > 0),
 completed_at timestamptz not null default now(),
 primary key (uid,attempt_id),
 check (score between 0 and total)
);
create index rt_quiz_history on private.rt_quiz_results (uid,chapter_id,completed_at desc,attempt_id);
alter table private.rt_quiz_results enable row level security;
revoke all on private.rt_quiz_results from public,anon,authenticated;
```

## Зачёты в Discord

Миграция [rt_exam_badges](rt_exam_badges.sql) добавляет версию попытки и контрольную сумму ответов. Порог в каждом тесте равен 80%. Бот выдаёт только отметки основных тем. Зачёты подтестов сохраняются независимо друг от друга и открывают основной тест. Решение о допусках остаётся за командиром.

Функция `gallery` получает вопросы и методичку из закрытой таблицы `private.rt_exam_catalog`. В ней поля `guide` и `catalog` содержат по семь объектов с общими идентификаторами. Поле `illustrations` дополняет фотографии из закрытого хранилища. У подпункта в методичке `testId` соответствует записи `parts[].id` в каталоге.

Сохранение результата и заявки на выдачу отметки происходит в одной транзакции. При сбое задание остаётся в `private.rt_quiz_badges`. Задача `rt-quiz-badges` раз в минуту проверяет наличие ожидающих записей. Срок между повторами увеличивается до часа. Повторная сдача не снимает ранее выданную роль.
