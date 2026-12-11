-- Horário diferente no domingo para um turno (ex.: 12:36 – 22:16 na semana,
-- 11:36 – 21:16 no domingo). Vazio = o domingo usa o horário normal.
-- Só acrescenta colunas; pode rodar mais de uma vez sem erro.

alter table public.turnos add column if not exists domingo_entrada time;
alter table public.turnos add column if not exists domingo_saida time;
alter table public.turnos add column if not exists domingo_intervalo text not null default ''
  check (char_length(domingo_intervalo) <= 30);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'turnos_domingo_completo') then
    alter table public.turnos add constraint turnos_domingo_completo
      check ((domingo_entrada is null) = (domingo_saida is null));
  end if;
end $$;
