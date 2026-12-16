-- v12: marca «Sense notes este trimestre» (per alumne i trimestre)
alter table public.evaluations add column if not exists sense_notes boolean not null default false;
