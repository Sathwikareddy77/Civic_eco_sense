import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, MapPin, ArrowLeft, Package, Clock, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";

interface TrashCollection {
  id: string;
  image_url: string;
  location_lat: number | null;
  location_lng: number | null;
  status: string;
  created_at: string;
  pickup_scheduled_at: string | null;
  completed_at: string | null;
  credits_pending: boolean;
  credits_awarded: number;
  admin_notes: string | null;
}

const SmartCollect = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [collections, setCollections] = useState<TrashCollection[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchCollections();
  }, []);

  const fetchCollections = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('trash_collections')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setCollections(data || []);
    } catch (error) {
      console.error('Error fetching collections:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const getLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          toast({
            title: "Location captured",
            description: "Your location has been added to the request.",
          });
        },
        (error) => {
          toast({
            title: "Location error",
            description: "Could not get your location. Please try again.",
            variant: "destructive",
          });
        }
      );
    }
  };

  const handleSubmit = async () => {
    if (!selectedImage) {
      toast({
        title: "Image required",
        description: "Please upload an image of your filled recyclable bag.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Upload image
      const fileExt = selectedImage.name.split('.').pop();
      const filePath = `${user.id}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('civic-images')
        .upload(filePath, selectedImage);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('civic-images')
        .getPublicUrl(filePath);

      // Create trash collection request
      const { error: insertError } = await supabase
        .from('trash_collections')
        .insert({
          user_id: user.id,
          image_url: publicUrl,
          location_lat: location?.lat,
          location_lng: location?.lng,
          status: 'pending',
        });

      if (insertError) throw insertError;

      toast({
        title: "Request submitted!",
        description: "Your trash collection request has been sent to municipal services.",
      });

      // Reset form
      setSelectedImage(null);
      setPreviewUrl("");
      setLocation(null);
      
      // Refresh collections
      fetchCollections();
    } catch (error) {
      console.error('Error submitting request:', error);
      toast({
        title: "Submission failed",
        description: "Please try again later.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400",
      scheduled: "bg-blue-500/20 text-blue-700 dark:text-blue-400",
      collected: "bg-green-500/20 text-green-700 dark:text-green-400",
      completed: "bg-purple-500/20 text-purple-700 dark:text-purple-400",
    };
    return styles[status as keyof typeof styles] || styles.pending;
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4" />;
      case 'scheduled':
        return <Package className="h-4 w-4" />;
      case 'collected':
      case 'completed':
        return <CheckCircle2 className="h-4 w-4" />;
      default:
        return <Clock className="h-4 w-4" />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">SmartCollect AI</h1>
            <p className="text-muted-foreground">Request pickup for your filled recyclable bags</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Submit Collection Request</CardTitle>
            <CardDescription>Upload a photo of your filled recyclable bag and we'll arrange pickup</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium">Upload Bag Image</label>
              <div className="border-2 border-dashed rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  id="image-upload"
                />
                <label htmlFor="image-upload" className="cursor-pointer">
                  {previewUrl ? (
                    <img src={previewUrl} alt="Preview" className="max-h-64 mx-auto rounded-lg" />
                  ) : (
                    <div className="space-y-2">
                      <Camera className="h-12 w-12 mx-auto text-muted-foreground" />
                      <p className="text-muted-foreground">Click to upload bag image</p>
                    </div>
                  )}
                </label>
              </div>
            </div>

            <Button variant="outline" onClick={getLocation} className="w-full">
              <MapPin className="mr-2 h-4 w-4" />
              {location ? "Location Added ✓" : "Add Location"}
            </Button>

            <Button onClick={handleSubmit} disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Submit Request"
              )}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your Collection Requests</CardTitle>
            <CardDescription>Track the status of your submissions</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : collections.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No requests yet</p>
            ) : (
              <div className="space-y-4">
                {collections.map((collection) => (
                  <Card key={collection.id}>
                    <CardContent className="p-4">
                      <div className="flex gap-4">
                        <img
                          src={collection.image_url}
                          alt="Trash bag"
                          className="w-24 h-24 object-cover rounded-lg"
                        />
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center justify-between">
                            <Badge className={getStatusBadge(collection.status)}>
                              <span className="flex items-center gap-1">
                                {getStatusIcon(collection.status)}
                                {collection.status.toUpperCase()}
                              </span>
                            </Badge>
                            <span className="text-sm text-muted-foreground">
                              {new Date(collection.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          
                          {collection.credits_pending && (
                            <div className="bg-gradient-to-r from-yellow-500/20 to-orange-500/20 p-3 rounded-lg border border-yellow-500/30">
                              <p className="text-sm font-medium flex items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Exciting rewards coming your way! 🎉
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Admin is processing your recyclables... Credits will be awarded soon!
                              </p>
                            </div>
                          )}
                          
                          {!collection.credits_pending && collection.credits_awarded > 0 && (
                            <div className="bg-green-500/20 p-3 rounded-lg border border-green-500/30">
                              <p className="text-sm font-medium text-green-700 dark:text-green-400">
                                🎊 Earned {collection.credits_awarded} EcoCredits!
                              </p>
                            </div>
                          )}
                          
                          {collection.admin_notes && (
                            <p className="text-sm text-muted-foreground">
                              <strong>Note:</strong> {collection.admin_notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default SmartCollect;
