-- Dados usados pelo modelo de impressão "Clássico" (igual à versão antiga):
-- intervalo de cada turno e cor do nome de cada pessoa na folha impressa.
-- Pode rodar mais de uma vez sem erro.

alter table public.turnos
  add column if not exists intervalo text not null default ''
  check (char_length(intervalo) <= 30);

alter table public.colaboradores
  add column if not exists cor text not null default ''
  check (cor = '' or cor ~ '^#[0-9a-fA-F]{6}$');
