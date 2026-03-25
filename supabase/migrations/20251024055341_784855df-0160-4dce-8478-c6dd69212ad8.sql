-- Add escalated_at column to track when complaints are auto-escalated
ALTER TABLE public.civic_complaints 
ADD COLUMN escalated_at timestamp with time zone,
ADD COLUMN priority integer DEFAULT 0;

-- Create index for faster queries on status and created_at
CREATE INDEX idx_civic_complaints_status_created ON public.civic_complaints(status, created_at);

-- Create function to auto-escalate old unresolved complaints
CREATE OR REPLACE FUNCTION auto_escalate_old_complaints()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Update complaints that are older than 3 days and not resolved
  UPDATE public.civic_complaints
  SET 
    escalated_at = NOW(),
    priority = priority + 1,
    updated_at = NOW()
  WHERE 
    status IN ('submitted', 'in_progress')
    AND created_at < NOW() - INTERVAL '3 days'
    AND (escalated_at IS NULL OR escalated_at < NOW() - INTERVAL '3 days');
END;
$$;