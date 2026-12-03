create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default 'Играч' check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  profile_name text;
begin
  profile_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    'Играч'
  );
  insert into public.profiles (id, handle, display_name)
  values (
    new.id,
    'player_' || substr(replace(new.id::text, '-', ''), 1, 12),
    left(profile_name, 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (sender_id, receiver_id),
  check (sender_id <> receiver_id)
);

create table if not exists public.friendships (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create or replace function public.is_friend(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.friendships f
    where f.user_id = auth.uid() and f.friend_id = target_user
  );
$$;

grant execute on function public.is_friend(uuid) to authenticated;
revoke all on function public.is_friend(uuid) from public, anon;

create or replace function public.sync_accepted_friendship()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    insert into public.friendships (user_id, friend_id)
    values (new.sender_id, new.receiver_id), (new.receiver_id, new.sender_id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_friend_request_accepted on public.friend_requests;
create trigger on_friend_request_accepted
  after update of status on public.friend_requests
  for each row execute procedure public.sync_accepted_friendship();

create table if not exists public.chess_games (
  id uuid primary key default gen_random_uuid(),
  white_player uuid not null references public.profiles(id) on delete cascade,
  black_player uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'completed', 'abandoned')),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  turn text not null default 'white' check (turn in ('white', 'black')),
  version integer not null default 0 check (version >= 0),
  last_move_from text,
  last_move_to text,
  last_san text,
  winner_id uuid references public.profiles(id) on delete set null,
  result text check (result in ('white_wins', 'black_wins', 'draw')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (white_player <> black_player)
);

create table if not exists public.chess_challenges (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  challenged_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid references public.chess_games(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (challenger_id <> challenged_id)
);

create table if not exists public.chess_moves (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.chess_games(id) on delete cascade,
  ply integer not null check (ply > 0),
  player_id uuid not null references public.profiles(id) on delete cascade,
  from_square text not null check (from_square ~ '^[a-h][1-8]$'),
  to_square text not null check (to_square ~ '^[a-h][1-8]$'),
  promotion text check (promotion in ('q', 'r', 'b', 'n')),
  san text not null,
  fen_after text not null,
  created_at timestamptz not null default now(),
  unique (game_id, ply)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('challenge_sent', 'challenge_accepted', 'chess_win', 'chess_draw')),
  details text not null check (char_length(details) between 1 and 240),
  created_at timestamptz not null default now()
);

create index if not exists friend_requests_receiver_status_idx on public.friend_requests (receiver_id, status, created_at desc);
create index if not exists friendships_friend_id_idx on public.friendships (friend_id, user_id);
create index if not exists chess_challenges_challenged_status_idx on public.chess_challenges (challenged_id, status, created_at desc);
create index if not exists chess_challenges_challenger_status_idx on public.chess_challenges (challenger_id, status, created_at desc);
create unique index if not exists chess_challenges_pending_pair_idx
  on public.chess_challenges (least(challenger_id, challenged_id), greatest(challenger_id, challenged_id))
  where status = 'pending';
create index if not exists chess_games_white_updated_idx on public.chess_games (white_player, updated_at desc);
create index if not exists chess_games_black_updated_idx on public.chess_games (black_player, updated_at desc);
create index if not exists chess_moves_game_ply_idx on public.chess_moves (game_id, ply);
create index if not exists messages_conversation_idx on public.messages (sender_id, recipient_id, created_at desc);
create index if not exists activities_created_idx on public.activities (created_at desc);

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.chess_challenges enable row level security;
alter table public.chess_games enable row level security;
alter table public.chess_moves enable row level security;
alter table public.messages enable row level security;
alter table public.activities enable row level security;

drop policy if exists "Profiles visible to signed-in players" on public.profiles;
create policy "Profiles visible to signed-in players"
  on public.profiles for select to authenticated using (true);
drop policy if exists "Players update their own profile" on public.profiles;
create policy "Players update their own profile"
  on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Players read their friend requests" on public.friend_requests;
create policy "Players read their friend requests"
  on public.friend_requests for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
drop policy if exists "Players send friend requests to friends" on public.friend_requests;
create policy "Players send friend requests to friends"
  on public.friend_requests for insert to authenticated
  with check (sender_id = auth.uid() and status = 'pending' and not public.is_friend(receiver_id));
drop policy if exists "Receivers answer pending requests" on public.friend_requests;

drop policy if exists "Players read their friendships" on public.friendships;
create policy "Players read their friendships"
  on public.friendships for select to authenticated using (user_id = auth.uid());
drop policy if exists "Players remove their own friendship" on public.friendships;

drop policy if exists "Players read their chess challenges" on public.chess_challenges;
create policy "Players read their chess challenges"
  on public.chess_challenges for select to authenticated
  using (challenger_id = auth.uid() or challenged_id = auth.uid());
drop policy if exists "Friends can send chess challenges" on public.chess_challenges;
create policy "Friends can send chess challenges"
  on public.chess_challenges for insert to authenticated
  with check (challenger_id = auth.uid() and status = 'pending' and public.is_friend(challenged_id));
drop policy if exists "Players decline received challenges" on public.chess_challenges;

drop policy if exists "Players read games they participate in" on public.chess_games;
create policy "Players read games they participate in"
  on public.chess_games for select to authenticated
  using (white_player = auth.uid() or black_player = auth.uid());

drop policy if exists "Players read moves from their games" on public.chess_moves;
create policy "Players read moves from their games"
  on public.chess_moves for select to authenticated
  using (exists (
    select 1 from public.chess_games g
    where g.id = game_id and (g.white_player = auth.uid() or g.black_player = auth.uid())
  ));

drop policy if exists "Friends read their conversation" on public.messages;
create policy "Friends read their conversation"
  on public.messages for select to authenticated
  using (
    (sender_id = auth.uid() and public.is_friend(recipient_id))
    or (recipient_id = auth.uid() and public.is_friend(sender_id))
  );
drop policy if exists "Players message accepted friends" on public.messages;
create policy "Players message accepted friends"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_friend(recipient_id));

drop policy if exists "Players read friend activity" on public.activities;
create policy "Players read friend activity"
  on public.activities for select to authenticated
  using (
    actor_id = auth.uid()
    or exists (
      select 1 from public.friendships f
      where f.user_id = auth.uid() and f.friend_id = actor_id
    )
  );
drop policy if exists "Players log challenge invitations" on public.activities;

create or replace function public.respond_to_friend_request(p_request_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.friend_requests%rowtype;
begin
  if p_status not in ('accepted', 'declined') then
    raise exception 'Invalid friend request response';
  end if;

  select * into v_request
  from public.friend_requests
  where id = p_request_id
  for update;

  if not found or v_request.receiver_id <> auth.uid() or v_request.status <> 'pending' then
    raise exception 'Friend request is unavailable';
  end if;

  update public.friend_requests set status = p_status where id = p_request_id;
end;
$$;

revoke all on function public.respond_to_friend_request(uuid, text) from public, anon;
grant execute on function public.respond_to_friend_request(uuid, text) to authenticated;

create or replace function public.log_chess_challenge()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_handle text;
begin
  select handle into v_handle from public.profiles where id = new.challenged_id;
  insert into public.activities (actor_id, kind, details)
  values (new.challenger_id, 'challenge_sent', 'Изпрати шахматно предизвикателство на @' || v_handle || '.');
  return new;
end;
$$;

drop trigger if exists on_chess_challenge_created on public.chess_challenges;
create trigger on_chess_challenge_created
  after insert on public.chess_challenges
  for each row execute procedure public.log_chess_challenge();
revoke all on function public.log_chess_challenge() from public, anon;

create or replace function public.decline_chess_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.chess_challenges
  set status = 'declined'
  where id = p_challenge_id
    and challenged_id = auth.uid()
    and status = 'pending';

  if not found then
    raise exception 'Challenge is unavailable';
  end if;
end;
$$;

revoke all on function public.decline_chess_challenge(uuid) from public, anon;
grant execute on function public.decline_chess_challenge(uuid) to authenticated;

create or replace function public.accept_chess_challenge(p_challenge_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_challenge public.chess_challenges%rowtype;
  v_game_id uuid;
begin
  select * into v_challenge
  from public.chess_challenges
  where id = p_challenge_id
  for update;

  if not found or v_challenge.challenged_id <> auth.uid() or v_challenge.status <> 'pending' then
    raise exception 'Challenge is unavailable';
  end if;
  if not public.is_friend(v_challenge.challenger_id) then
    raise exception 'You are no longer friends';
  end if;

  insert into public.chess_games (white_player, black_player)
  values (v_challenge.challenger_id, v_challenge.challenged_id)
  returning id into v_game_id;

  update public.chess_challenges
  set status = 'accepted', game_id = v_game_id
  where id = p_challenge_id;

  insert into public.activities (actor_id, kind, details)
  values (auth.uid(), 'challenge_accepted', 'Прието е шахматно предизвикателство.');

  return v_game_id;
end;
$$;

grant execute on function public.accept_chess_challenge(uuid) to authenticated;
revoke all on function public.accept_chess_challenge(uuid) from public, anon;

create or replace function public.remove_friend(p_friend_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.friendships
  where (user_id = auth.uid() and friend_id = p_friend_id)
     or (user_id = p_friend_id and friend_id = auth.uid());
end;
$$;

grant execute on function public.remove_friend(uuid) to authenticated;
revoke all on function public.remove_friend(uuid) from public, anon;

grant select on public.profiles to authenticated;
grant update (handle, display_name) on public.profiles to authenticated;
grant select, insert on public.friend_requests to authenticated;
grant select on public.friendships to authenticated;
grant select, insert on public.chess_challenges to authenticated;
grant select on public.chess_games to authenticated;
grant select on public.chess_moves to authenticated;
grant select, insert on public.messages to authenticated;
grant select on public.activities to authenticated;

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['friend_requests', 'friendships', 'chess_challenges', 'chess_games', 'chess_moves', 'messages', 'activities']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
    end loop;
  end if;
end;
$$;
