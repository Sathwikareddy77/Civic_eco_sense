-- Create trash collection requests table
CREATE TABLE public.trash_collections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  image_url TEXT NOT NULL,
  location_lat NUMERIC,
  location_lng NUMERIC,
  status TEXT NOT NULL DEFAULT 'pending',
  priority INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  pickup_scheduled_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  credits_pending BOOLEAN DEFAULT true,
  credits_awarded INTEGER DEFAULT 0,
  admin_notes TEXT
);

-- Enable RLS
ALTER TABLE public.trash_collections ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can create their own trash collection requests"
ON public.trash_collections
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own trash collection requests"
ON public.trash_collections
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all trash collection requests"
ON public.trash_collections
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update all trash collection requests"
ON public.trash_collections
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_trash_collections_updated_at
BEFORE UPDATE ON public.trash_collections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create index for better performance
CREATE INDEX idx_trash_collections_status ON public.trash_collections(status, created_at DESC);
CREATE INDEX idx_trash_collections_user ON public.trash_collections(user_id, created_at DESC);