-- Create storage buckets for waste and civic complaint images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('waste-images', 'waste-images', true, 20971520, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']),
  ('civic-images', 'civic-images', true, 20971520, ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

-- Storage policies for waste-images bucket
CREATE POLICY "Anyone can view waste images"
ON storage.objects FOR SELECT
USING (bucket_id = 'waste-images');

CREATE POLICY "Authenticated users can upload waste images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'waste-images' 
  AND auth.role() = 'authenticated'
);

CREATE POLICY "Users can update their own waste images"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'waste-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own waste images"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'waste-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Storage policies for civic-images bucket
CREATE POLICY "Anyone can view civic images"
ON storage.objects FOR SELECT
USING (bucket_id = 'civic-images');

CREATE POLICY "Authenticated users can upload civic images"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'civic-images' 
  AND auth.role() = 'authenticated'
);

CREATE POLICY "Users can update their own civic images"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'civic-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own civic images"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'civic-images' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);