import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { Loader2, Upload, ArrowLeft, MapPin, Clock, CheckCircle2, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";

interface UserComplaint {
  id: string;
  issue_type: string;
  category: string;
  status: string;
  created_at: string;
  escalated_at: string | null;
  priority: number;
  image_url: string;
}

const CivicReport = () => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [classification, setClassification] = useState<any>(null);
  const [userComplaints, setUserComplaints] = useState<UserComplaint[]>([]);
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    loadUserComplaints();
  }, []);

  const loadUserComplaints = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('civic_complaints')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setUserComplaints(data);
    } catch (error) {
      console.error('Error loading complaints:', error);
    }
  };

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
        description: "Please select an image of the civic issue",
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
          description: "Please sign in to submit complaints",
          variant: "destructive",
        });
        navigate("/auth");
        return;
      }

      // Check for duplicate complaints from this user in the last 24 hours
      const { data: recentComplaints, error: checkError } = await supabase
        .from('civic_complaints')
        .select('id, image_url')
        .eq('user_id', user.id)
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

      if (checkError) throw checkError;

      if (recentComplaints && recentComplaints.length > 0) {
        toast({
          title: "Duplicate Check",
          description: "You have submitted a similar complaint recently. Please wait 24 hours before submitting another.",
          variant: "destructive",
        });
        return;
      }

      // Upload image to storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('civic-images')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('civic-images')
        .getPublicUrl(fileName);

      // Call AI classification edge function
      const { data: classificationData, error: classifyError } = await supabase.functions
        .invoke('classify-civic-issue', {
          body: { imageUrl: publicUrl }
        });

      if (classifyError) throw classifyError;

      setClassification(classificationData);

      // Save to database
      const { error: dbError } = await supabase
        .from('civic_complaints')
        .insert({
          user_id: user.id,
          image_url: publicUrl,
          issue_type: classificationData.issue_type,
          category: classificationData.category,
          confidence_score: classificationData.confidence_score,
          points_earned: classificationData.points_earned,
          assigned_department: classificationData.assigned_department,
          description: description || classificationData.description,
        });

      if (dbError) throw dbError;

      // Update user's civic points
      const { data: profile } = await supabase
        .from('profiles')
        .select('civic_points')
        .eq('user_id', user.id)
        .single();
      
      if (profile) {
        await supabase
          .from('profiles')
          .update({ civic_points: profile.civic_points + classificationData.points_earned })
          .eq('user_id', user.id);
      }

      toast({
        title: "Success!",
        description: `Complaint submitted! You earned ${classificationData.points_earned} CivicPoints 🏆`,
      });

      // Reload user complaints
      await loadUserComplaints();

    } catch (error: any) {
      console.error('Error:', error);
      
      // Check if it's an invalid civic issue image error
      if (error.message?.includes('Invalid civic issue image')) {
        toast({
          title: "Invalid Image",
          description: "Please upload an image containing an actual civic infrastructure issue (pothole, garbage overflow, broken lights, water leaks, etc.). Pictures of people, landscapes, or non-civic issues are not accepted.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: error.message || "Failed to submit complaint. Please try again.",
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      pothole: 'bg-orange-500',
      garbage_overflow: 'bg-yellow-500',
      water_leak: 'bg-blue-500',
      broken_light: 'bg-purple-500',
      illegal_dumping: 'bg-red-500',
      other: 'bg-gray-500'
    };
    return colors[category] || 'bg-muted';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'submitted':
        return <Clock className="h-4 w-4" />;
      case 'in_progress':
        return <AlertCircle className="h-4 w-4" />;
      case 'resolved':
        return <CheckCircle2 className="h-4 w-4" />;
      default:
        return <Clock className="h-4 w-4" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'submitted':
        return 'bg-yellow-500';
      case 'in_progress':
        return 'bg-blue-500';
      case 'resolved':
        return 'bg-green-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-secondary/20 to-accent/5 py-8">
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
              <div className="p-2 rounded-lg bg-accent/10">
                <MapPin className="h-6 w-6 text-accent" />
              </div>
              <div>
                <CardTitle className="text-2xl">CivicSense AI</CardTitle>
                <CardDescription>Report civic issues with AI-powered detection</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="image">Issue Image *</Label>
                <Input
                  id="image"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={loading}
                  className="cursor-pointer"
                />
                <p className="text-xs text-muted-foreground">
                  Upload a clear photo of the civic issue (pothole, garbage, leak, etc.)
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Additional Description (Optional)</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide any additional details about the issue..."
                  disabled={loading}
                  rows={3}
                />
              </div>

              {preview && (
                <div className="space-y-4">
                  <img 
                    src={preview} 
                    alt="Preview" 
                    className="w-full max-h-96 object-contain rounded-lg border-2"
                  />
                  
                  {classification && (
                    <Card className="bg-muted/50">
                      <CardHeader>
                        <CardTitle className="text-lg">Detection Results</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div>
                          <p className="text-sm text-muted-foreground">Issue Type</p>
                          <p className="font-semibold">{classification.issue_type}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Category</p>
                          <Badge className={`${getCategoryColor(classification.category)} text-white`}>
                            {classification.category.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Assigned Department</p>
                          <p className="font-semibold">{classification.assigned_department}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">AI Analysis</p>
                          <p className="text-sm">{classification.description}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Confidence Score</p>
                          <p className="font-semibold">{(classification.confidence_score * 100).toFixed(1)}%</p>
                        </div>
                        <div className="pt-2 border-t">
                          <p className="text-lg font-bold text-accent">
                            🏆 {classification.points_earned} CivicPoints Earned!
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
                  variant="secondary"
                  className="flex-1 bg-accent text-accent-foreground hover:bg-accent/90"
                  size="lg"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Upload className="mr-2 h-4 w-4" />
                      Submit Complaint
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
                      setDescription("");
                      setClassification(null);
                    }}
                  >
                    New Report
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* User's Complaints Status */}
        {userComplaints.length > 0 && (
          <Card className="border-2 mt-6">
            <CardHeader>
              <CardTitle>Your Complaints Status</CardTitle>
              <CardDescription>Track the status of your submitted civic issues</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {userComplaints.map((complaint) => (
                  <div 
                    key={complaint.id} 
                    className={`p-4 rounded-lg border-2 ${
                      complaint.escalated_at ? 'border-red-500 bg-red-50 dark:bg-red-950/20' : 'border-border'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <img 
                        src={complaint.image_url} 
                        alt={complaint.issue_type}
                        className="w-20 h-20 object-cover rounded-lg"
                      />
                      <div className="flex-1 space-y-2">
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold">{complaint.issue_type}</h4>
                            <Badge className={`${getCategoryColor(complaint.category)} text-white mt-1`}>
                              {complaint.category.replace('_', ' ')}
                            </Badge>
                          </div>
                          <Badge className={`${getStatusColor(complaint.status)} text-white`}>
                            <span className="mr-1">{getStatusIcon(complaint.status)}</span>
                            {complaint.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>Submitted {formatDistanceToNow(new Date(complaint.created_at), { addSuffix: true })}</span>
                          {complaint.escalated_at && (
                            <Badge variant="destructive" className="text-xs">
                              🚨 Escalated - Priority {complaint.priority}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default CivicReport;
