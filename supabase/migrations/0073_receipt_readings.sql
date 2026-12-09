-- Every AI receipt reading the expense system in /erp asks for: who, when, how
-- it went. The daily caps (20 per person, 300 for everyone, per Bangkok day)
-- count these rows. No file, no reading and no key are kept.
create table if not exists fittbuilder_receipt_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  status int not null,
  ms int not null,
  bytes int not null,
  mime text not null
);

create index if not exists fittbuilder_receipt_readings_user_day
  on fittbuilder_receipt_readings (user_id, created_at);
create index if not exists fittbuilder_receipt_readings_day
  on fittbuilder_receipt_readings (created_at);

-- Written and read by the server's admin client only.
alter table fittbuilder_receipt_readings enable row level security;
