-- A proteção do último administrador passa a valer só para mudança de papel.
-- Excluir o usuário (Authentication → Users) volta a funcionar; se não sobrar
-- administrador, a próxima conta criada vira administradora (função criar_perfil).
drop trigger if exists perfis_ultimo_admin on public.perfis;
create trigger perfis_ultimo_admin before update on public.perfis
  for each row execute function public.proteger_ultimo_admin();
