GRANT DELETE ON TABLE public.reports TO authenticated;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "hapus laporan sendiri" ON public.reports FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);