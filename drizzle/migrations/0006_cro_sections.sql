ALTER TABLE public.operative_reports
  ADD COLUMN IF NOT EXISTS installation text,
  ADD COLUMN IF NOT EXISTS abord text,
  ADD COLUMN IF NOT EXISTS exploration text,
  ADD COLUMN IF NOT EXISTS gestes text,
  ADD COLUMN IF NOT EXISTS spo text,
  ADD COLUMN IF NOT EXISTS prelevement_bacterio boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prelevement_bacterio_details text,
  ADD COLUMN IF NOT EXISTS prelevement_anapath boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prelevement_anapath_details text;