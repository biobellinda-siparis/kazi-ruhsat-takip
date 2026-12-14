-- Güncelleme 1: Ruhsat numarası otomatik (1'den başlayarak) verilir.
-- Supabase > SQL Editor > New query içine yapıştırıp "Run" deyin. Bir kez çalıştırmanız yeterli.

create sequence if not exists public.ruhsat_no_seq start 1;
grant usage, select on sequence public.ruhsat_no_seq to authenticated;

-- Numarası olmayan eski kayıtlara kayıt sırasıyla numara ver
do $$
declare r record;
begin
  for r in select id from public.ruhsatlar where ruhsat_no is null or ruhsat_no = '' order by created_at loop
    update public.ruhsatlar set ruhsat_no = nextval('public.ruhsat_no_seq')::text where id = r.id;
  end loop;
end $$;

-- Elle girilmiş sayısal numaralar varsa sıradaki numara onların üstünden devam etsin
select setval('public.ruhsat_no_seq', greatest(
  coalesce((select max(ruhsat_no::bigint) from public.ruhsatlar where ruhsat_no ~ '^[0-9]+$'), 0),
  (select case when is_called then last_value else last_value - 1 end from public.ruhsat_no_seq), 0) + 1, false);

-- Yeni kayıtta numarayı veritabanı verir (aynı anda kaydedilse de çakışmaz); sonradan değiştirilemez
create or replace function public.ruhsat_no_ver() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.ruhsat_no := nextval('public.ruhsat_no_seq')::text;
  else
    new.ruhsat_no := old.ruhsat_no;
  end if;
  return new;
end $$;
drop trigger if exists ruhsat_no_ver on public.ruhsatlar;
-- "z_" öneki: kurum_alan_koru tetikleyicisinden sonra çalışsın
drop trigger if exists z_ruhsat_no_ver on public.ruhsatlar;
create trigger z_ruhsat_no_ver before insert or update on public.ruhsatlar for each row execute function public.ruhsat_no_ver();
