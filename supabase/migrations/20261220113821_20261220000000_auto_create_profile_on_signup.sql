-- Cria automaticamente o perfil do estudante quando uma conta é criada,
-- para que Dashboard, Arena e Perfil tenham dados logo após o cadastro.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profile (user_id, name, handle, avatar_initials, avatar_color, level_name, bio, member_since_label)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    '@' || coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    upper(left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)), 2)),
    'pink',
    'Code Rat',
    'Estudante de programação em evolução constante.',
    'Membro desde hoje'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
