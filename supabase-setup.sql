-- =============================================
-- Slow Flip CRM - Supabase Database Setup
-- Run this in: Supabase Dashboard → SQL Editor
-- =============================================

-- Properties
CREATE TABLE properties (
  id TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  purchase_price NUMERIC,
  date_purchased TEXT,
  beds NUMERIC,
  baths NUMERIC,
  sqft INTEGER,
  lot_size TEXT,
  paid_off BOOLEAN DEFAULT FALSE,
  thumbnail_path TEXT,
  description TEXT,
  insurance_carrier TEXT,
  insurance_price NUMERIC,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tenants
CREATE TABLE tenants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
  name TEXT,
  phone TEXT,
  email TEXT,
  date_sold TEXT,
  price_sold NUMERIC,
  down_payment NUMERIC,
  payment_software TEXT,
  monthly_total NUMERIC,
  first_payment TEXT,
  monthly_pi NUMERIC,
  monthly_insurance NUMERIC,
  monthly_tax NUMERIC,
  move_out_date TEXT,
  status TEXT DEFAULT 'current',
  notes TEXT,
  sort_order INTEGER DEFAULT 0
);

-- Payments (monthly checkbox tracking)
CREATE TABLE payments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  amount NUMERIC,
  paid BOOLEAN DEFAULT FALSE,
  paid_date TEXT
);

-- Ledger entries
CREATE TABLE ledger_entries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  for_month TEXT,
  date_received TEXT,
  amount NUMERIC DEFAULT 0,
  pi NUMERIC DEFAULT 0,
  insurance NUMERIC DEFAULT 0,
  tax NUMERIC DEFAULT 0,
  method TEXT
);

-- Expenses
CREATE TABLE expenses (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
  name TEXT,
  amount NUMERIC DEFAULT 0,
  date TEXT
);

-- Notes
CREATE TABLE notes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
  text TEXT,
  date TEXT
);

-- Documents (file stored in Supabase Storage)
CREATE TABLE documents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
  name TEXT,
  file_path TEXT,
  upload_date TEXT
);

-- Photos (file stored in Supabase Storage)
CREATE TABLE photos (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  property_id TEXT REFERENCES properties(id) ON DELETE CASCADE,
  file_path TEXT,
  sort_order INTEGER DEFAULT 0
);

-- Enable Row Level Security on all tables
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;

-- Policies: any logged-in user can read/write everything (shared account)
CREATE POLICY "auth_all" ON properties FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON tenants FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON payments FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON ledger_entries FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON expenses FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON notes FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON documents FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "auth_all" ON photos FOR ALL USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- Storage buckets for photos and documents
INSERT INTO storage.buckets (id, name, public) VALUES ('photos', 'photos', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('documents', 'documents', false);

-- Storage policies
CREATE POLICY "auth_upload_photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'photos' AND auth.uid() IS NOT NULL);
CREATE POLICY "auth_read_photos" ON storage.objects FOR SELECT USING (bucket_id = 'photos');
CREATE POLICY "auth_delete_photos" ON storage.objects FOR DELETE USING (bucket_id = 'photos' AND auth.uid() IS NOT NULL);

CREATE POLICY "auth_upload_docs" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'documents' AND auth.uid() IS NOT NULL);
CREATE POLICY "auth_read_docs" ON storage.objects FOR SELECT USING (bucket_id = 'documents' AND auth.uid() IS NOT NULL);
CREATE POLICY "auth_delete_docs" ON storage.objects FOR DELETE USING (bucket_id = 'documents' AND auth.uid() IS NOT NULL);
