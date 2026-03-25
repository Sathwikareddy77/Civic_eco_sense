import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { Loader2, Upload, ArrowLeft, Recycle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

// Calculate file hash for duplicate detection
const calculateFileHash = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return hashHex;
};

const WasteClassify = () => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [classification, setClassification] = useState<any>(null);
  const [showDisposalDialog, setShowDisposalDialog] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(selectedFile);
      setClassification(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast({
        title: "Error",
        description: "Please select an image to classify",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({
          title: "Authentication Required",
          description: "Please sign in to submit waste classifications",
          variant: "destructive",
        });
        navigate("/auth");
        return;
      }

      // Check for duplicate image FIRST (before upload)
      const fileHash = await calculateFileHash(file);
      
      // Check localStorage for recent submissions (last 24 hours)
      const recentHashes = JSON.parse(localStorage.getItem('recentWasteHashes') || '[]');
      const now = Date.now();
      const validHashes = recentHashes.filter((item: any) => now - item.timestamp < 24 * 60 * 60 * 1000);
      
      if (validHashes.some((item: any) => item.hash === fileHash)) {
        toast({
          title: "Duplicate Submission",
          description: "You have already submitted this exact image recently. Please upload a different image.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      // Check for duplicate waste submissions from this user in the last hour
      const { data: recentSubmissions, error: checkError } = await supabase
        .from('waste_submissions')
        .select('id')
        .eq('user_id', user.id)
        .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString());

      if (checkError) throw checkError;

      if (recentSubmissions && recentSubmissions.length >= 3) {
        toast({
          title: "Too Many Submissions",
          description: "You can only submit 3 waste classifications per hour. Please try again later.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      // Upload image to storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('waste-images')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('waste-images')
        .getPublicUrl(fileName);

      // Call AI classification edge function
      const { data: classificationData, error: classifyError } = await supabase.functions
        .invoke('classify-waste', {
          body: { imageUrl: publicUrl }
        });

      if (classifyError) throw classifyError;

      setClassification(classificationData);
      setShowDisposalDialog(true);

      // Save to database
      const { error: dbError } = await supabase
        .from('waste_submissions')
        .insert({
          user_id: user.id,
          image_url: publicUrl,
          marked_image_url: classificationData.marked_image_url || null,
          waste_type: classificationData.waste_type,
          category: classificationData.category,
          recyclability: classificationData.recyclability,
          confidence_score: classificationData.confidence_score,
          credits_earned: classificationData.credits_earned,
        });

      if (dbError) throw dbError;

      // Store hash in localStorage to prevent future duplicates
      validHashes.push({ hash: fileHash, timestamp: now });
      localStorage.setItem('recentWasteHashes', JSON.stringify(validHashes));

      // Update user's eco credits
      const { data: profile } = await supabase
        .from('profiles')
        .select('eco_credits')
        .eq('user_id', user.id)
        .maybeSingle();
      
      if (profile) {
        await supabase
          .from('profiles')
          .update({ eco_credits: profile.eco_credits + classificationData.credits_earned })
          .eq('user_id', user.id);
      }

      toast({
        title: "Success!",
        description: `Waste classified! You earned ${classificationData.credits_earned} EcoCredits 🌿`,
      });

    } catch (error: any) {
      console.error('Error:', error);
      
      // Check if it's an invalid waste image error
      if (error.message?.includes('Invalid waste image')) {
        toast({
          title: "Invalid Image",
          description: "Please upload an image containing actual waste or recyclable items. Pictures of people, landscapes, or non-waste items are not accepted.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: error.message || "Failed to classify waste. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const getRecyclabilityColor = (recyclability: string) => {
    switch (recyclability) {
      case 'recyclable': return 'bg-primary text-primary-foreground';
      case 'compostable': return 'bg-success text-white';
      case 'non_recyclable': return 'bg-destructive text-destructive-foreground';
      default: return 'bg-muted';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/20 to-primary/5 py-8">
      <div className="container max-w-4xl mx-auto px-4">
        <Button 
          variant="ghost" 
          onClick={() => navigate(-1)}
          className="mb-6"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back
        </Button>

        <Card className="border-2">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Recycle className="h-6 w-6 text-primary" />
              </div>
              <div>
                <CardTitle className="text-2xl">EcoClassifier AI</CardTitle>
                <CardDescription>Upload waste image for AI classification</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="image">Waste Image</Label>
                <Input
                  id="image"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={loading}
                  className="cursor-pointer"
                />
              </div>

              {preview && (
                <div className="space-y-4">
                  {classification?.marked_image_url ? (
                    <div>
                      <p className="text-sm font-semibold mb-2 text-center">AI Analysis (Green = Recyclable, Red = Non-recyclable)</p>
                      <img 
                        src={classification.marked_image_url} 
                        alt="Marked waste" 
                        className="w-full max-h-96 object-contain rounded-lg border-2 border-primary"
                      />
                    </div>
                  ) : (
                    <img 
                      src={preview} 
                      alt="Preview" 
                      className="w-full max-h-96 object-contain rounded-lg border-2"
                    />
                  )}
                  
                  {classification && (
                    <Card className="bg-muted/50">
                      <CardHeader>
                        <CardTitle className="text-lg">Classification Results</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {classification.has_multiple_items && classification.items && (
                          <div className="mb-4 p-4 bg-primary/10 rounded-lg">
                            <p className="font-semibold text-sm mb-3">🔍 Detected {classification.items.length} Items:</p>
                            <div className="space-y-3">
                              {classification.items.map((item: any, index: number) => (
                                <div key={index} className="flex items-center justify-between p-3 bg-background rounded border">
                                  <div className="flex-1">
                                    <p className="font-semibold text-sm">{index + 1}. {item.waste_type}</p>
                                    <div className="flex gap-2 mt-1">
                                      <Badge variant="secondary" className="text-xs">{item.category}</Badge>
                                      <Badge className={`text-xs ${getRecyclabilityColor(item.recyclability)}`}>
                                        {item.recyclability}
                                      </Badge>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-primary font-bold">+{item.credits_earned}</p>
                                    <p className="text-xs text-muted-foreground">{(item.confidence_score * 100).toFixed(0)}%</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {!classification.has_multiple_items && (
                          <>
                            <div>
                              <p className="text-sm text-muted-foreground">Waste Type</p>
                              <p className="font-semibold">{classification.waste_type}</p>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Category</p>
                              <Badge variant="secondary">{classification.category}</Badge>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Recyclability</p>
                              <Badge className={getRecyclabilityColor(classification.recyclability)}>
                                {classification.recyclability}
                              </Badge>
                            </div>
                            <div>
                              <p className="text-sm text-muted-foreground">Confidence Score</p>
                              <p className="font-semibold">{(classification.confidence_score * 100).toFixed(1)}%</p>
                            </div>
                          </>
                        )}
                        
                        <div className="pt-2 border-t">
                          <p className="text-lg font-bold text-primary">
                            🌿 {classification.credits_earned} EcoCredits Earned!
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <Button 
                  type="submit" 
                  disabled={loading || !file}
                  className="flex-1"
                  size="lg"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Classifying...
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Classify Waste
                    </>
                  )}
                </Button>
                {classification && (
                  <Button 
                    type="button" 
                    variant="outline"
                    onClick={() => {
                      setFile(null);
                      setPreview("");
                      setClassification(null);
                    }}
                  >
                    New Submission
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={showDisposalDialog} onOpenChange={setShowDisposalDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {classification?.recyclability === 'recyclable' || classification?.recyclability === 'compostable'
                ? '♻️ Recyclable Item Detected'
                : '🗑️ Non-Recyclable Item'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base pt-2">
              {classification?.recyclability === 'recyclable' ? (
                <span>
                  Great! This item is <strong>recyclable</strong>. Please dispose of it in a <strong className="text-primary">recyclable bag</strong> to help protect our environment.
                </span>
              ) : classification?.recyclability === 'compostable' ? (
                <span>
                  Excellent! This item is <strong>compostable</strong>. Please dispose of it in a <strong className="text-success">compost bin or recyclable bag</strong> for organic waste.
                </span>
              ) : (
                <span>
                  This item is <strong>not recyclable</strong>. Please dispose of it safely in a <strong className="text-destructive">regular dustbin</strong>.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>Got it!</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default WasteClassify;
