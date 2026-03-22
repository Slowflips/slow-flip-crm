-- =============================================
-- Run this in Supabase SQL Editor to add missing columns
-- =============================================

-- Add lender fields to properties
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_name TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_phone TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_email TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_payment_amount NUMERIC;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_num_payments INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_start_date TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_end_date TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lender_total_loaned NUMERIC;

-- Add thumbnail URL to properties
ALTER TABLE properties ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;

-- Add storage_path and url to photos
ALTER TABLE photos ADD COLUMN IF NOT EXISTS storage_path TEXT;
ALTER TABLE photos ADD COLUMN IF NOT EXISTS url TEXT;

-- Add storage_path to documents
ALTER TABLE documents ADD COLUMN IF NOT EXISTS storage_path TEXT;

-- Add loan_end_date to tenants (app uses this instead of move_out_date)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS loan_end_date TEXT;

-- Add property_id to payments and ledger_entries (app includes it)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS property_id TEXT;
ALTER TABLE ledger_entries ADD COLUMN IF NOT EXISTS property_id TEXT;

-- Add created_at to tables that need ordering
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE notes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE photos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE documents ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
