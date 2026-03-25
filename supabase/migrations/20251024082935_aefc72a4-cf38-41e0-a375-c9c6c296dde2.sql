-- Add marked_image_url column to waste_submissions to store AI-marked images
ALTER TABLE public.waste_submissions 
ADD COLUMN marked_image_url text;