# Подтверждение заявки и сохранение входа

Дополнение к существующей базе RT. Применяется один раз после создания таблиц заявок, галереи и допуска участников. Не содержит значений секретов.

- Код из `private.challenges` подтверждает Discord ID до отправки заявки. Срок действия составляет 10 минут. При отправке код расходуется, а заявка сразу попадает в `private.forms`. Старая таблица `rt_join_checks` больше не используется обработчиком и оставлена для совместимости со старой схемой.
- Код для входа действует 24 часа с момента выдачи или до первого использования. Пять попыток на код. Запрос повторной отправки действующего кода сохраняет число попыток и дату окончания.
- Браузер хранит ключ устройства без возможности экспорта. Сервер хранит открытый ключ. Подпись действительна только для одного запроса в течение 90 секунд.
- Устройство запоминается на 30 дней с последнего восстановления сеанса. Выход удаляет устройство и все его активные сеансы. Новое решение по допуску сбрасывает сохранённые входы участника.
- Задание `rt-auth-clean` удаляет просроченные записи каждые пять минут.

```sql
create table private.rt_join_checks(
 uid text primary key check (uid ~ '^[1-9][0-9]{16,19}$'),
 id uuid unique not null,
 details jsonb not null check (jsonb_typeof(details)='object'),
 channel_id text, message_id text,
 expires timestamptz not null default now()+interval '15 minutes',
 check_after timestamptz not null default now()
);
create table private.rt_devices(
 id uuid primary key, uid text not null,
 public_key text not null check(length(public_key)=87),
 expires timestamptz not null default now()+interval '30 days'
);
create index rt_device_uid on private.rt_devices(uid);
create table private.rt_device_nonces(
 nonce uuid primary key default gen_random_uuid(),
 device_id uuid not null references private.rt_devices(id) on delete cascade,
 expires timestamptz not null default now()+interval '90 seconds'
);
create index rt_nonce_device on private.rt_device_nonces(device_id);
alter table private.gallery_sessions add column device_id uuid references private.rt_devices(id) on delete cascade;
create index gallery_device on private.gallery_sessions(device_id);
alter table private.rt_join_checks enable row level security;
alter table private.rt_devices enable row level security;
alter table private.rt_device_nonces enable row level security;
revoke all on private.rt_join_checks, private.rt_devices, private.rt_device_nonces from public,anon,authenticated;

-- Approval and recovery use the same one-time challenge. Resending cannot silently
-- invalidate a valid DM or reset its number of attempts. No plaintext codes at rest.
create function private.rt_login_code(p_uid text) returns table(ref uuid,pin text,valid_to timestamptz)
language plpgsql security invoker set search_path='' as $$
declare
 pepper text; mac bytea; candidate uuid; expiry timestamptz; hashed text;
begin
 if p_uid is null or p_uid !~ '^[1-9][0-9]{16,19}$' then raise exception 'invalid member'; end if;
 select decrypted_secret into strict pepper from vault.decrypted_secrets where name='recruit-pepper';
 perform pg_advisory_xact_lock(hashtextextended('rt-code-'||p_uid,0));
 select sid,expires,digest into candidate,expiry,hashed from private.gallery_codes
  where uid=p_uid and attempts<5 and expires>now()+interval '1 minute' for update;
 loop
  if candidate is null then
   candidate:=gen_random_uuid(); expiry:=now()+interval '24 hours';
  end if;
  mac:=extensions.hmac('rt-signin|'||p_uid||'|'||candidate::text,pepper,'sha256');
  pin:=lpad(((get_byte(mac,0)*65536+get_byte(mac,1)*256+get_byte(mac,2)) % 1000000)::text,6,'0');
  ref:=candidate;
  valid_to:=expiry;
  if hashed is null then
   insert into private.gallery_codes(uid,sid,digest,expires,attempts)
   values(p_uid,ref,encode(extensions.digest(pepper||'|media|'||p_uid||'|'||ref::text||'|'||pin,'sha256'),'hex'),expiry,0)
   on conflict(uid) do update set sid=excluded.sid,digest=excluded.digest,expires=excluded.expires,attempts=0;
   exit;
  end if;
  exit when hashed=encode(extensions.digest(pepper||'|media|'||p_uid||'|'||ref::text||'|'||pin,'sha256'),'hex');
  candidate:=null; hashed:=null;
 end loop;
 return next;
end;
$$;
revoke all on function private.rt_login_code(text) from public,anon,authenticated;

create function private.rt_reset_access() returns trigger
 language plpgsql security invoker set search_path='' as $$
declare target text;
begin
 target:=case when TG_OP='DELETE' then old.uid else new.uid end;
 delete from private.rt_devices where uid=target;
 delete from private.gallery_sessions where uid=target;
 delete from private.gallery_codes where uid=target;
 return null;
end;
$$;
revoke all on function private.rt_reset_access() from public,anon,authenticated;
create trigger rt_refresh_approval after insert or update or delete on private.rt_admissions
 for each row execute function private.rt_reset_access();

select cron.schedule('rt-recruit-check','10 seconds',$$
 select private.run_recruit_queue() where exists (select 1 from private.forms where status in ('pending','approving') or (status in ('approved','rejected') and review_state->>'closed'='false'))
 or exists(select 1 from private.rt_join_checks where check_after<=now() or expires<=now())
$$);
select cron.schedule('rt-auth-clean','*/5 * * * *',$$
 delete from private.rt_join_checks where expires<=now();
 delete from private.rt_device_nonces where expires<=now();
 delete from private.rt_devices where expires<=now();
$$);
```

## Независимое рассмотрение заявок

Миграция `rt_independent_review_after_channel_notice` добавляет проверку для принятых, одобряемых и отклонённых анкет. Уведомление в канале и готовая карточка проверяющего обязательны. Сервер сверяет полномочия с Discord при каждом решении.

```sql
alter table private.forms add constraint rt_review_by_another_member
check (
  status = 'pending' or (
    reviewer is not null and reviewer <> uid and reviewer ~ '^[1-9][0-9]{16,19}$'
    and decided_at is not null
    and message_id is not null and message_id ~ '^[1-9][0-9]{16,19}$'
    and (review_state->>'alerted') is not distinct from 'true'
    and (review_state->'cards'->reviewer->>'ready') is not distinct from 'true'
  )
);
```
