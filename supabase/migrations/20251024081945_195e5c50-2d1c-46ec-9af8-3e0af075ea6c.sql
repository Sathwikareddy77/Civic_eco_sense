-- Add columns to track withdrawal source for proper refunding
ALTER TABLE public.withdrawals 
ADD COLUMN IF NOT EXISTS eco_credits_used integer DEFAULT 0,
ADD COLUMN IF NOT EXISTS civic_points_used integer DEFAULT 0;

-- Update existing withdrawals to assume they used eco_credits
UPDATE public.withdrawals 
SET eco_credits_used = amount, civic_points_used = 0
WHERE eco_credits_used = 0 AND civic_points_used = 0;