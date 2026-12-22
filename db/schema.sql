-- Twiggy Genie: Postgres schema (Neon or Supabase)

create table users (
  id             uuid primary key default gen_random_uuid(),
  email          text unique,                 -- null for eval-token users
  password_hash  text,
  diet           text not null check (diet in ('veg','jain','eggetarian','nonveg')),
  allergens      text[] not null default '{}',
  default_budget integer check (default_budget > 0),
  city           text not null,
  address        text,
  lat            double precision not null,   -- city centre if no address
  lng            double precision not null,
  created_at     timestamptz not null default now()
);

create table api_tokens (
  token_hash text primary key,                -- SHA-256; never store the raw token
  user_id    uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null
);

create table restaurants (
  id          text primary key,               -- R001
  name        text not null,
  city        text not null,
  cuisine     text not null,
  description text not null,                  -- untrusted: never send to the model
  lat         double precision not null,
  lng         double precision not null,
  rating      numeric(2,1) not null,
  open_hours  text not null,                  -- may cross midnight
  is_open     boolean not null,
  price_band  smallint not null
);

create table dishes (
  id            text primary key,             -- D0001
  restaurant_id text not null references restaurants(id),
  name          text not null,
  veg_type      text not null check (veg_type in ('veg','egg','nonveg')),
  jain_friendly boolean not null,
  spice_level   smallint not null check (spice_level between 0 and 5),
  allergens     text[] not null default '{}',
  price         integer not null,             -- rupees
  prep_minutes  integer not null,
  rating        numeric(2,1) not null
);
create index on dishes (restaurant_id);
create index on restaurants (city);

-- One cart per user, from one restaurant at a time
create table carts (
  user_id       uuid primary key references users(id) on delete cascade,
  restaurant_id text references restaurants(id),
  version       integer not null default 1    -- bump on every change
);

create table cart_items (
  user_id uuid not null references carts(user_id) on delete cascade,
  dish_id text not null references dishes(id),
  qty     integer not null check (qty between 1 and 50),
  primary key (user_id, dish_id)
);

-- Created by preview_order, consumed by place_order
create table confirmations (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references users(id) on delete cascade,
  cart_version integer not null,              -- stale if the cart changed
  total        integer not null,
  expires_at   timestamptz not null,
  used_at      timestamptz                    -- single use
);

create table orders (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references users(id),
  restaurant_id   text not null references restaurants(id),
  confirmation_id uuid not null unique references confirmations(id),
  total           integer not null,
  eta_minutes     integer not null,
  placed_at       timestamptz not null default now(),
  cancelled_at    timestamptz                 -- status is derived from these times
);
create index on orders (user_id);

create table order_items (
  order_id uuid not null references orders(id) on delete cascade,
  dish_id  text not null references dishes(id),
  qty      integer not null,
  price    integer not null,                  -- price at time of order
  primary key (order_id, dish_id)
);
