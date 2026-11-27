-- BMB Cagnotte : base de données partagée (Supabase / PostgreSQL)
-- À exécuter une seule fois dans Supabase : SQL Editor > New query > Run.
--
-- Sécurité : aucune table n'est accessible directement depuis l'application.
-- Tout passe par les 4 fonctions publiques en bas du fichier, qui vérifient le code saisi.

create function bmb_new_code() returns text
language sql volatile as $$
  -- 10 caractères aléatoires (sans I ni O, faciles à confondre)
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(r.b, i) % 32 + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as b) r,
       unnest(array[0,1,2,3,4,5,9,10,11,12]) as i
$$;

create table bmb_club (
  id        boolean primary key default true check (id),
  admin_code text not null,
  club_code  text not null
);
insert into bmb_club (admin_code, club_code) values (bmb_new_code(), bmb_new_code());

create table bmb_teams (
  id           text primary key,
  name         text not null check (length(trim(name)) between 1 and 60),
  goal_cents   integer not null default 0 check (goal_cents >= 0),
  manager_code text not null unique default bmb_new_code(),
  created_at   timestamptz not null default now()
);

create table bmb_players (
  id      text primary key,
  team_id text not null references bmb_teams on delete cascade,
  name    text not null check (length(trim(name)) between 1 and 60),
  active  boolean not null default true,
  unique (id, team_id)
);

create table bmb_fine_types (
  id           text primary key,
  team_id      text not null references bmb_teams on delete cascade,
  label        text not null check (length(trim(label)) between 1 and 80),
  amount_cents integer not null check (amount_cents > 0)
);

create table bmb_fines (
  id           text primary key,
  team_id      text not null references bmb_teams on delete cascade,
  player_id    text not null,
  label        text not null check (length(trim(label)) between 1 and 80),
  amount_cents integer not null check (amount_cents > 0),
  date         date not null,
  foreign key (player_id, team_id) references bmb_players (id, team_id)
);

create table bmb_payments (
  id           text primary key,
  team_id      text not null references bmb_teams on delete cascade,
  player_id    text not null,
  amount_cents integer not null check (amount_cents > 0),
  date         date not null,
  foreign key (player_id, team_id) references bmb_players (id, team_id)
);

create table bmb_movements (
  id           text primary key,
  team_id      text not null references bmb_teams on delete cascade,
  label        text not null check (length(trim(label)) between 1 and 80),
  amount_cents integer not null check (amount_cents <> 0),
  date         date not null
);

alter table bmb_club       enable row level security;
alter table bmb_teams      enable row level security;
alter table bmb_players    enable row level security;
alter table bmb_fine_types enable row level security;
alter table bmb_fines      enable row level security;
alter table bmb_payments   enable row level security;
alter table bmb_movements  enable row level security;
revoke all on bmb_club, bmb_teams, bmb_players, bmb_fine_types,
              bmb_fines, bmb_payments, bmb_movements from anon, authenticated;

-- Rôle associé à un code
create function bmb_auth(p_code text, out role text, out team_id text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from bmb_club c where c.admin_code = p_code) then
    role := 'admin';
  elsif exists (select 1 from bmb_club c where c.club_code = p_code) then
    role := 'viewer';
  else
    select 'manager', t.id into role, team_id from bmb_teams t where t.manager_code = p_code;
  end if;
  if role is null then
    raise exception 'CODE_INVALIDE';
  end if;
end $$;

create function bmb_require_edit(p_code text, p_team text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a record;
begin
  select * into a from bmb_auth(p_code);
  if a.role = 'admin' or (a.role = 'manager' and a.team_id = p_team) then
    return;
  end if;
  raise exception 'INTERDIT';
end $$;

-- 1. Lecture : toutes les données du club
create function bmb_snapshot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a record;
begin
  select * into a from bmb_auth(p_code);
  return jsonb_build_object(
    'session', jsonb_build_object('role', a.role, 'teamId', a.team_id),
    'codes', case when a.role = 'admin' then jsonb_build_object(
        'club', (select club_code from bmb_club),
        'teams', (select coalesce(jsonb_object_agg(id, manager_code), '{}') from bmb_teams)
      ) end,
    'data', jsonb_build_object(
      'teams', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'goalCents', goal_cents) order by created_at, id), '[]')
        from bmb_teams),
      'players', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'teamId', team_id, 'name', name, 'active', active)), '[]')
        from bmb_players),
      'fineTypes', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'teamId', team_id, 'label', label, 'amountCents', amount_cents)
          order by amount_cents, label), '[]')
        from bmb_fine_types),
      'fines', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'teamId', team_id, 'playerId', player_id, 'label', label,
          'amountCents', amount_cents, 'date', date)), '[]')
        from bmb_fines),
      'payments', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'teamId', team_id, 'playerId', player_id,
          'amountCents', amount_cents, 'date', date)), '[]')
        from bmb_payments),
      'movements', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'teamId', team_id, 'label', label,
          'amountCents', amount_cents, 'date', date)), '[]')
        from bmb_movements)
    )
  );
end $$;

-- 2. Ajout / modification
create function bmb_save(p_code text, p_entity text, p_rows jsonb) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  r jsonb;
  v_id text;
  v_team text;
  v_count integer;
begin
  perform bmb_auth(p_code);
  for r in select * from jsonb_array_elements(p_rows) loop
    v_id := r->>'id';

    if p_entity = 'team' then
      if exists (select 1 from bmb_teams where id = v_id) then
        perform bmb_require_edit(p_code, v_id);
        update bmb_teams set name = r->>'name', goal_cents = (r->>'goalCents')::int
        where id = v_id;
      else
        if (select role from bmb_auth(p_code)) <> 'admin' then
          raise exception 'INTERDIT';
        end if;
        insert into bmb_teams (id, name, goal_cents)
        values (v_id, r->>'name', (r->>'goalCents')::int);
      end if;
      continue;
    end if;

    v_team := r->>'teamId';
    perform bmb_require_edit(p_code, v_team);

    -- La clause « where ... team_id » empêche de modifier une ligne d'une autre équipe
    if p_entity = 'player' then
      insert into bmb_players as t (id, team_id, name, active)
      values (v_id, v_team, r->>'name', (r->>'active')::boolean)
      on conflict (id) do update set name = excluded.name, active = excluded.active
      where t.team_id = excluded.team_id;
    elsif p_entity = 'fineType' then
      insert into bmb_fine_types as t (id, team_id, label, amount_cents)
      values (v_id, v_team, r->>'label', (r->>'amountCents')::int)
      on conflict (id) do update set label = excluded.label, amount_cents = excluded.amount_cents
      where t.team_id = excluded.team_id;
    elsif p_entity = 'fine' then
      insert into bmb_fines as t (id, team_id, player_id, label, amount_cents, date)
      values (v_id, v_team, r->>'playerId', r->>'label', (r->>'amountCents')::int, (r->>'date')::date)
      on conflict (id) do update set player_id = excluded.player_id, label = excluded.label,
        amount_cents = excluded.amount_cents, date = excluded.date
      where t.team_id = excluded.team_id;
    elsif p_entity = 'payment' then
      insert into bmb_payments as t (id, team_id, player_id, amount_cents, date)
      values (v_id, v_team, r->>'playerId', (r->>'amountCents')::int, (r->>'date')::date)
      on conflict (id) do update set player_id = excluded.player_id,
        amount_cents = excluded.amount_cents, date = excluded.date
      where t.team_id = excluded.team_id;
    elsif p_entity = 'movement' then
      insert into bmb_movements as t (id, team_id, label, amount_cents, date)
      values (v_id, v_team, r->>'label', (r->>'amountCents')::int, (r->>'date')::date)
      on conflict (id) do update set label = excluded.label,
        amount_cents = excluded.amount_cents, date = excluded.date
      where t.team_id = excluded.team_id;
    else
      raise exception 'INVALIDE';
    end if;

    get diagnostics v_count = row_count;
    if v_count = 0 then
      raise exception 'INTERDIT';
    end if;
  end loop;
end $$;

-- 3. Suppression
create function bmb_delete(p_code text, p_entity text, p_id text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_table text;
  v_team text;
begin
  perform bmb_auth(p_code);

  if p_entity = 'team' then
    if (select role from bmb_auth(p_code)) <> 'admin' then
      raise exception 'INTERDIT';
    end if;
    delete from bmb_teams where id = p_id;
    return;
  end if;

  v_table := case p_entity
    when 'player' then 'bmb_players'
    when 'fineType' then 'bmb_fine_types'
    when 'fine' then 'bmb_fines'
    when 'payment' then 'bmb_payments'
    when 'movement' then 'bmb_movements'
  end;
  if v_table is null then
    raise exception 'INVALIDE';
  end if;

  execute format('select team_id from %I where id = $1', v_table) into v_team using p_id;
  if v_team is null then
    return;
  end if;
  perform bmb_require_edit(p_code, v_team);

  begin
    execute format('delete from %I where id = $1', v_table) using p_id;
  exception when foreign_key_violation then
    raise exception 'JOUEUR_AVEC_HISTORIQUE';
  end;
end $$;

-- 4. Changer un code (administrateur uniquement)
create function bmb_reset_code(p_code text, p_target text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if (select role from bmb_auth(p_code)) <> 'admin' then
    raise exception 'INTERDIT';
  end if;
  if p_target = 'club' then
    update bmb_club set club_code = bmb_new_code() where id;
  else
    update bmb_teams set manager_code = bmb_new_code() where id = p_target;
    if not found then
      raise exception 'INVALIDE';
    end if;
  end if;
end $$;

revoke execute on function bmb_new_code(), bmb_auth(text), bmb_require_edit(text, text)
  from public, anon, authenticated;
grant execute on function bmb_snapshot(text), bmb_save(text, text, jsonb),
  bmb_delete(text, text, text), bmb_reset_code(text, text) to anon, authenticated;

-- Affiche tes deux premiers codes : note-les !
select admin_code as "Code administrateur (garde-le pour toi)",
       club_code  as "Code club (à partager aux joueurs)"
from bmb_club;
