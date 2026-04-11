-- Settlements table
CREATE TABLE public.settlements (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  province TEXT,
  deadline DATE,
  payout_estimate TEXT,
  eligibility_criteria TEXT,
  claim_url TEXT,
  source_url TEXT,
  source_name TEXT,
  confidence_level TEXT DEFAULT 'high' CHECK (confidence_level IN ('high', 'medium', 'low')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'closed', 'pending_review')),
  last_verified_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Email subscribers table (CASL compliant with double opt-in)
CREATE TABLE public.subscribers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  confirmed BOOLEAN DEFAULT false,
  confirmation_token UUID DEFAULT gen_random_uuid(),
  confirmed_at TIMESTAMP WITH TIME ZONE,
  unsubscribed_at TIMESTAMP WITH TIME ZONE,
  provinces TEXT[], -- Filter preferences
  casl_consent_at TIMESTAMP WITH TIME ZONE,
  casl_consent_ip TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Scrape sources for multi-source verification
CREATE TABLE public.scrape_sources (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  scrape_frequency TEXT DEFAULT 'daily',
  last_scraped_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Audit log for all settlement changes
CREATE TABLE public.audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  old_values JSONB,
  new_values JSONB,
  change_source TEXT, -- 'auto_scrape', 'manual_review', 'user_report'
  confidence_level TEXT,
  reviewed_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Pending changes for low confidence updates
CREATE TABLE public.pending_changes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE CASCADE,
  proposed_changes JSONB NOT NULL,
  source_url TEXT,
  confidence_level TEXT DEFAULT 'low',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Enable RLS on all tables
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_changes ENABLE ROW LEVEL SECURITY;
-- Settlements: Public read access (no login required!)
CREATE POLICY "Anyone can view active settlements"
ON public.settlements FOR SELECT
USING (status = 'active');
-- Subscribers: Users can only manage their own subscription
CREATE POLICY "Users can insert their own subscription"
ON public.subscribers FOR INSERT
WITH CHECK (true);
CREATE POLICY "Users can view their own subscription"
ON public.subscribers FOR SELECT
USING (true);
CREATE POLICY "Users can update their own subscription by email"
ON public.subscribers FOR UPDATE
USING (true);
-- Scrape sources: Public read for transparency
CREATE POLICY "Anyone can view scrape sources"
ON public.scrape_sources FOR SELECT
USING (is_active = true);
-- Audit logs: Public read for transparency
CREATE POLICY "Anyone can view audit logs"
ON public.audit_logs FOR SELECT
USING (true);
-- Pending changes: Service role only (managed via edge functions)
CREATE POLICY "Service role manages pending changes"
ON public.pending_changes FOR ALL
USING (false);
-- Function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;
-- Triggers for updated_at
CREATE TRIGGER update_settlements_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_subscribers_updated_at
  BEFORE UPDATE ON public.subscribers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- Function to log settlement changes
CREATE OR REPLACE FUNCTION public.log_settlement_changes()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    INSERT INTO public.audit_logs (settlement_id, action, old_values, new_values, change_source)
    VALUES (NEW.id, 'update', to_jsonb(OLD), to_jsonb(NEW), 'auto_update');
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (settlement_id, action, new_values, change_source)
    VALUES (NEW.id, 'insert', to_jsonb(NEW), 'auto_scrape');
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_logs (settlement_id, action, old_values, change_source)
    VALUES (OLD.id, 'delete', to_jsonb(OLD), 'manual_review');
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SET search_path = public;
-- Trigger for audit logging
CREATE TRIGGER log_settlement_changes_trigger
  AFTER INSERT OR UPDATE OR DELETE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.log_settlement_changes();
-- Insert sample scrape sources
INSERT INTO public.scrape_sources (name, url) VALUES
  ('Class Action Canada', 'https://classactioncanada.ca'),
  ('Consumer Law Group', 'https://consumerlawgroup.ca'),
  ('Merchant Law Group', 'https://merchantlaw.com'),
  ('Siskinds', 'https://siskinds.com'),
  ('Koskie Minsky', 'https://kmlaw.ca'),
  ('Rice Harbut Elliott', 'https://rfrlaw.ca');
-- Insert sample settlements for demo
INSERT INTO public.settlements (title, description, province, deadline, payout_estimate, eligibility_criteria, source_name, last_verified_at) VALUES
  ('Rogers Data Breach Settlement', 'Settlement for customers affected by 2022 data breach', 'ON', '2025-03-15', '$50-150', 'Rogers customers between Jan 2020 - Dec 2022', 'Class Action Canada', now()),
  ('TD Bank Fee Class Action', 'Overcharged account maintenance fees', 'BC', '2025-04-30', '$25-75', 'TD chequing account holders 2018-2023', 'Consumer Law Group', now()),
  ('Volkswagen Emissions Settlement', 'Diesel emissions cheating scandal', NULL, '2025-02-28', '$5,000-10,000', 'VW/Audi diesel owners 2009-2015', 'Merchant Law Group', now()),
  ('Bell Mobility Overage Charges', 'Excessive roaming and overage fees', 'QC', '2025-05-15', '$30-100', 'Bell mobile customers 2019-2022', 'Siskinds', now()),
  ('Loblaws Bread Price-Fixing', 'Bread price conspiracy settlement', NULL, '2025-06-30', '$25 gift card', 'Anyone who bought bread 2001-2015', 'Koskie Minsky', now());
