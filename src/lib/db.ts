import postgres from "postgres";
import { TABLES } from "./config";
import { emptyState } from "./poker/engine";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

declare global {
  var __sql: postgres.Sql | undefined;
  var __schemaReady: Promise<void> | undefined;
}

function makeSql() {
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, {
    max: 5,
    idle_timeout: 20,
    onnotice: () => {},
    prepare: false, // compatible with pgbouncer / Neon pooler
    ssl: url.includes("localhost") || url.includes("127.0.0.1") ? false : "require",
    types: {
      // bigint -> JS number (amounts are micro-USDC; safe well past $9B)
      bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
  });
}

export function sql() {
  if (!globalThis.__sql) globalThis.__sql = makeSql();
  return globalThis.__sql;
}

const SCHEMA = `
create table if not exists users (
  id text primary key,
  seq bigserial,
  username text unique,
  avatar text not null default 'cards',
  wallet text,
  xp bigint not null default 0,
  hands_played bigint not null default 0,
  hands_won bigint not null default 0,
  net_profit bigint not null default 0,
  biggest_pot bigint not null default 0,
  total_wagered bigint not null default 0,
  chat_count bigint not null default 0,
  daily_streak int not null default 0,
  last_daily date,
  badges text[] not null default '{}',
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists users_xp_idx on users (xp desc);
create index if not exists users_profit_idx on users (net_profit desc);
create index if not exists users_lname_idx on users (lower(username));

create table if not exists poker_tables (
  id text primary key,
  state jsonb not null,
  next_tick timestamptz,
  updated_at timestamptz not null default now()
);
-- each table's settings (TableDef); private rooms are created by players and joined by code
alter table poker_tables add column if not exists def jsonb;
alter table poker_tables add column if not exists private boolean not null default false;
alter table poker_tables add column if not exists code text;
alter table poker_tables add column if not exists owner_id text;
alter table poker_tables add column if not exists created_at timestamptz not null default now();
create unique index if not exists poker_tables_code_idx on poker_tables (code) where code is not null;
create index if not exists poker_tables_owner_idx on poker_tables (owner_id) where private;

create table if not exists deposits (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id),
  table_id text not null,
  seat int not null,
  amount bigint not null,
  message text not null,
  status text not null default 'created',
  signature text,
  last_valid_height bigint,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists deposits_user_idx on deposits (user_id, created_at desc);

create table if not exists payouts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id),
  wallet text not null,
  amount bigint not null,
  table_id text,
  reason text,
  status text not null default 'pending',
  signature text,
  last_valid_height bigint,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payouts_status_idx on payouts (status, created_at);
create index if not exists payouts_user_idx on payouts (user_id, created_at desc);

create table if not exists withdrawals (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id),
  destination text not null,
  amount bigint not null,
  message text not null,
  status text not null default 'created',
  signature text,
  last_valid_height bigint,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists withdrawals_user_idx on withdrawals (user_id, created_at desc);

alter table users add column if not exists earn_on boolean not null default false;
-- what each micro-kUSDC of the player's is owed, in player-index units (see playerIndex in earn.ts)
alter table users add column if not exists earn_units double precision;
create table if not exists earn_index (id int primary key, idx double precision not null, apy double precision not null, at timestamptz not null);
alter table users alter column avatar set default 'cards';

create table if not exists earn_txs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references users(id),
  kind text not null,
  amount bigint not null,
  message text not null,
  status text not null default 'created',
  signature text,
  last_valid_height bigint,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table earn_txs add column if not exists fee bigint not null default 0;
create index if not exists earn_txs_user_idx on earn_txs (user_id, created_at desc);

alter table users add column if not exists rep int not null default 0;
alter table users add column if not exists tips_sent bigint not null default 0;
alter table users add column if not exists tips_received bigint not null default 0;
alter table users add column if not exists play_chips bigint not null default 0;
alter table users add column if not exists last_free_chips date;

create table if not exists tips (
  id uuid primary key default gen_random_uuid(),
  from_id text not null references users(id),
  to_id text not null references users(id),
  to_wallet text not null,
  amount bigint not null,
  message text not null,
  status text not null default 'created',
  signature text,
  last_valid_height bigint,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tips_from_idx on tips (from_id, created_at desc);
create index if not exists tips_to_idx on tips (to_id, created_at desc);

create table if not exists reps (
  id bigserial primary key,
  from_id text not null references users(id),
  to_id text not null references users(id),
  created_at timestamptz not null default now()
);
create index if not exists reps_from_idx on reps (from_id, created_at desc);

-- rep: each player rates another +1 or -1, once, and can change it any time
create table if not exists rep_votes (
  from_id text not null references users(id),
  to_id text not null references users(id),
  value smallint not null check (value in (-1, 1)),
  updated_at timestamptz not null default now(),
  primary key (from_id, to_id)
);
create index if not exists rep_votes_to_idx on rep_votes (to_id);
-- one-time carry-over of the old +1 reps
insert into rep_votes (from_id, to_id, value)
  select distinct from_id, to_id, 1 from reps where from_id <> to_id and not exists (select 1 from rep_votes)
  on conflict do nothing;
update users u set rep = s.total from (select to_id, sum(value)::int as total from rep_votes group by to_id) s where u.id = s.to_id and u.rep <> s.total;

create table if not exists hands (
  id bigserial primary key,
  table_id text not null,
  hand_no int not null,
  seed text not null,
  seed_hash text not null,
  board text[] not null,
  pot bigint not null,
  players jsonb not null,
  created_at timestamptz not null default now()
);
-- who was dealt in and whose numbers were mixed in; null for hands before the sealed-card shuffle
alter table hands add column if not exists fair jsonb;
create index if not exists hands_table_idx on hands (table_id, id desc);
create index if not exists hands_players_idx on hands using gin (players jsonb_path_ops);

-- games against the house, free chips only (src/lib/house/rounds.ts)
create table if not exists house_seeds (
  user_id text primary key references users(id),
  seed text not null -- secret until its round is over
);
create table if not exists house_rounds (
  id uuid primary key,
  user_id text not null references users(id),
  game text not null,
  bet bigint not null,
  payout bigint not null default 0,
  state jsonb not null,
  server_seed text not null, -- secret while active
  client_seed text not null,
  active boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists house_rounds_user_idx on house_rounds (user_id, game, created_at desc);
create unique index if not exists house_rounds_active_idx on house_rounds (user_id, game) where active;

-- browsers with the site open, for the online count
create table if not exists visitors (
  id text primary key,
  last_seen timestamptz not null default now()
);
create index if not exists visitors_seen_idx on visitors (last_seen);
create table if not exists chat (
  id bigserial primary key,
  user_id text not null references users(id),
  body text not null,
  created_at timestamptz not null default now()
);
alter table chat add column if not exists kind text not null default 'user';
alter table chat add column if not exists meta jsonb;

-- GIPHY results shared by every server, and the hourly call budget
create table if not exists gif_cache (key text primary key, data jsonb not null, at timestamptz not null default now());
create table if not exists gif_budget (hour text primary key, n int not null default 0);

create table if not exists kv (
  key text primary key,
  value text not null
);

-- total USDC won from pots: added empty, filled once from hand history, then kept up by applyEffects
alter table users add column if not exists total_won bigint;
update users u set total_won = coalesce((
  select sum((p->>'won')::bigint)
  from hands h join poker_tables t on t.id = h.table_id, jsonb_array_elements(h.players) p
  where coalesce(t.def->>'currency', 'usdc') = 'usdc' and p->>'userId' = u.id
), 0) where u.total_won is null;
alter table users alter column total_won set default 0;
create index if not exists users_total_won_idx on users (total_won desc nulls last);

-- USDC held (wallet, savings and cash-table stacks), refreshed in batches for the leaderboard
alter table users add column if not exists usdc_balance bigint;
alter table users add column if not exists usdc_balance_at timestamptz;
-- player chose to stay off the USDC balance leaderboard
alter table users add column if not exists hide_balance boolean not null default false;
create index if not exists users_usdc_balance_idx on users (usdc_balance desc nulls last);
`;

export function ensureSchema(): Promise<void> {
  if (!globalThis.__schemaReady) {
    globalThis.__schemaReady = (async () => {
      const db = sql();
      await db.unsafe(SCHEMA);
      for (const t of TABLES) {
        await db`insert into poker_tables (id, state, def) values (${t.id}, ${db.json(emptyState(t.maxSeats) as never)}, ${db.json(t as never)})
          on conflict (id) do update set def = excluded.def`;
      }
    })().catch((e) => {
      globalThis.__schemaReady = undefined;
      throw e;
    });
  }
  return globalThis.__schemaReady;
}

export async function db() {
  await ensureSchema();
  return sql();
}

export type UserRow = {
  id: string;
  seq: number;
  username: string | null;
  avatar: string;
  wallet: string | null;
  xp: number;
  hands_played: number;
  hands_won: number;
  net_profit: number;
  biggest_pot: number;
  total_wagered: number;
  chat_count: number;
  daily_streak: number;
  last_daily: string | null;
  badges: string[];
  earn_on: boolean;
  hide_balance: boolean;
  rep: number;
  tips_sent: number;
  play_chips: number;
  last_free_chips: string | null;
  tips_received: number;
  created_at: string;
};
