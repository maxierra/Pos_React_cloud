alter table public.download_events
  add column if not exists locality text,
  add column if not exists pc_status text
    check (pc_status in ('windows_10', 'windows_11', 'no', 'unsure'));
