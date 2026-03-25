import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, LogOut, FileText, Trash2, PackageCheck, Coins } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";

interface CivicComplaint {
  id: string;
  issue_type: string;
  category: string;
  status: string;
  description: string;
  image_url: string;
  points_earned: number;
  assigned_department: string;
  created_at: string;
  location_lat: number;
  location_lng: number;
  confidence_score: number;
  escalated_at: string | null;
  priority: number;
}

interface WasteSubmission {
  id: string;
  waste_type: string;
  category: string;
  recyclability: string;
  image_url: string;
  marked_image_url: string | null;
  credits_earned: number;
  verified: boolean;
  created_at: string;
  confidence_score: number;
}

interface TrashCollection {
  id: string;
  user_id: string;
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

interface Withdrawal {
  id: string;
  user_id: string;
  amount: number;
  payment_method: string;
  payment_details: any;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

const Admin = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [civicComplaints, setCivicComplaints] = useState<CivicComplaint[]>([]);
  const [wasteSubmissions, setWasteSubmissions] = useState<WasteSubmission[]>([]);
  const [trashCollections, setTrashCollections] = useState<TrashCollection[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedWasteSubmission, setSelectedWasteSubmission] = useState<WasteSubmission | null>(null);
  const [showWasteDialog, setShowWasteDialog] = useState(false);

  useEffect(() => {
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    try {
      const [complaintsResult, submissionsResult, collectionsResult, withdrawalsResult] = await Promise.all([
        supabase.from("civic_complaints").select("*"),
        supabase.from("waste_submissions").select("*").order("created_at", { ascending: false }),
        supabase.from("trash_collections").select("*").order("created_at", { ascending: false }),
        supabase.from("withdrawals").select("*").order("created_at", { ascending: false })
      ]);

      if (complaintsResult.error) throw complaintsResult.error;
      if (submissionsResult.error) throw submissionsResult.error;
      if (collectionsResult.error) throw collectionsResult.error;
      if (withdrawalsResult.error) throw withdrawalsResult.error;

      // Sort complaints: escalated first (by priority desc), then by created_at desc
      const sortedComplaints = (complaintsResult.data || []).sort((a, b) => {
        if (a.escalated_at && !b.escalated_at) return -1;
        if (!a.escalated_at && b.escalated_at) return 1;
        if (a.escalated_at && b.escalated_at) {
          if (b.priority !== a.priority) return b.priority - a.priority;
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      setCivicComplaints(sortedComplaints);
      setWasteSubmissions(submissionsResult.data || []);
      setTrashCollections(collectionsResult.data || []);
      setWithdrawals(withdrawalsResult.data || []);
    } catch (error) {
      console.error("Error loading admin data:", error);
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  const triggerAutoEscalation = async () => {
    try {
      toast.loading("Checking for old unresolved complaints...");
      const { error } = await supabase.rpc('auto_escalate_old_complaints');
      
      if (error) throw error;
      
      toast.success("Auto-escalation complete!");
      await loadAdminData();
    } catch (error) {
      console.error("Error running auto-escalation:", error);
      toast.error("Failed to run auto-escalation");
    }
  };

  const updateComplaintStatus = async (id: string, status: "submitted" | "in_progress" | "resolved" | "rejected") => {
    try {
      const { error } = await supabase
        .from("civic_complaints")
        .update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null })
        .eq("id", id);

      if (error) throw error;
      toast.success("Status updated successfully");
      loadAdminData();
    } catch (error) {
      console.error("Error updating status:", error);
      toast.error("Failed to update status");
    }
  };

  const updateCollectionStatus = async (id: string, status: string, creditsAwarded?: number, notes?: string) => {
    try {
      const updateData: any = { 
        status, 
        completed_at: status === "completed" ? new Date().toISOString() : null 
      };
      
      if (creditsAwarded !== undefined) {
        updateData.credits_awarded = creditsAwarded;
        updateData.credits_pending = false;
        
        // Get user_id to update their profile
        const collection = trashCollections.find(c => c.id === id);
        if (collection) {
        const { data: profile, error: profileFetchError } = await supabase
          .from('profiles')
          .select('eco_credits')
          .eq('user_id', collection.user_id)
          .maybeSingle();
          
          if (profileFetchError) {
            console.error("Error fetching profile:", profileFetchError);
            throw new Error("Failed to fetch user profile");
          }
          
          if (profile) {
            const newCredits = profile.eco_credits + creditsAwarded;
            const { error: profileUpdateError } = await supabase
              .from('profiles')
              .update({ eco_credits: newCredits })
              .eq('user_id', collection.user_id);
            
            if (profileUpdateError) {
              console.error("Error updating profile:", profileUpdateError);
              throw new Error("Failed to update user credits");
            }
            
            console.log(`Updated user ${collection.user_id} credits from ${profile.eco_credits} to ${newCredits}`);
          }
        }
      }
      
      if (notes) {
        updateData.admin_notes = notes;
      }

      const { error } = await supabase
        .from("trash_collections")
        .update(updateData)
        .eq("id", id);

      if (error) throw error;
      
      if (creditsAwarded !== undefined) {
        toast.success(`Collection updated and ${creditsAwarded} credits awarded!`);
      } else {
        toast.success("Collection updated successfully");
      }
      
      loadAdminData();
    } catch (error) {
      console.error("Error updating collection:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update collection");
    }
  };

  const updateWithdrawalStatus = async (id: string, status: string, adminNotes?: string) => {
    try {
      console.log(`[Withdrawal] Starting update for withdrawal ${id} to status ${status}`);
      
      const withdrawal = withdrawals.find(w => w.id === id);
      
      if (!withdrawal) {
        console.error(`[Withdrawal] Could not find withdrawal with id ${id} in local state`);
        throw new Error("Withdrawal not found in local state");
      }

      const updateData: any = { status };
      if (adminNotes) {
        updateData.admin_notes = adminNotes;
      }

      console.log(`[Withdrawal] Found withdrawal:`, {
        id: withdrawal.id,
        user_id: withdrawal.user_id,
        amount: withdrawal.amount,
        current_status: withdrawal.status
      });

      // If completing withdrawal, deduct points from user
      if (status === "completed" && withdrawal.status !== "completed") {
        console.log(`[Withdrawal] Status is completed, attempting to deduct points`);

        const { data: profile, error: profileFetchError } = await supabase
          .from('profiles')
          .select('eco_credits, civic_points, user_id')
          .eq('user_id', withdrawal.user_id)
          .maybeSingle();
        
        if (profileFetchError) {
          console.error("[Withdrawal] Error fetching profile:", profileFetchError);
          throw new Error(`Failed to fetch user profile: ${profileFetchError.message}`);
        }
        
        if (!profile) {
          console.error(`[Withdrawal] No profile found for user ${withdrawal.user_id}`);
          throw new Error("User profile not found");
        }
        
        console.log(`[Withdrawal] Current profile:`, {
          user_id: profile.user_id,
          eco_credits: profile.eco_credits,
          civic_points: profile.civic_points,
          total: profile.eco_credits + profile.civic_points
        });
        
        const totalBalance = profile.eco_credits + profile.civic_points;
        
        if (totalBalance < withdrawal.amount) {
          console.error(`[Withdrawal] Insufficient balance. Total: ${totalBalance}, Requested: ${withdrawal.amount}`);
          throw new Error(`Insufficient balance. User has ${totalBalance} but withdrawal is for ${withdrawal.amount}`);
        }
        
        // Deduct from eco_credits first, then civic_points if needed
        let newEcoCredits = profile.eco_credits;
        let newCivicPoints = profile.civic_points;
        let remaining = withdrawal.amount;
        
        if (newEcoCredits >= remaining) {
          newEcoCredits -= remaining;
        } else {
          remaining -= newEcoCredits;
          newEcoCredits = 0;
          newCivicPoints -= remaining;
        }
        
        console.log(`[Withdrawal] New balances will be: eco_credits=${newEcoCredits}, civic_points=${newCivicPoints}`);
        
        const { error: profileUpdateError } = await supabase
          .from('profiles')
          .update({ 
            eco_credits: newEcoCredits,
            civic_points: newCivicPoints 
          })
          .eq('user_id', withdrawal.user_id);
        
        if (profileUpdateError) {
          console.error("[Withdrawal] Error updating profile:", profileUpdateError);
          throw new Error(`Failed to deduct user balance: ${profileUpdateError.message}`);
        }
        
        console.log(`[Withdrawal] Successfully deducted ${withdrawal.amount} points from user ${withdrawal.user_id}`);
      }

      // If rejecting withdrawal (and it was previously completed), add points back to correct balance
      if (status === "rejected" && withdrawal.status === "completed") {
        console.log(`[Withdrawal] Status changed from completed to rejected, adding points back`);

        const { data: profile, error: profileFetchError } = await supabase
          .from('profiles')
          .select('eco_credits, civic_points, user_id')
          .eq('user_id', withdrawal.user_id)
          .maybeSingle();
        
        if (profileFetchError) {
          console.error("[Withdrawal] Error fetching profile:", profileFetchError);
          throw new Error(`Failed to fetch user profile: ${profileFetchError.message}`);
        }
        
        if (!profile) {
          console.error(`[Withdrawal] No profile found for user ${withdrawal.user_id}`);
          throw new Error("User profile not found");
        }
        
        // Get the tracked amounts from the withdrawal record
        const ecoCreditsToRefund = (withdrawal as any).eco_credits_used || withdrawal.amount;
        const civicPointsToRefund = (withdrawal as any).civic_points_used || 0;
        
        const newEcoCredits = profile.eco_credits + ecoCreditsToRefund;
        const newCivicPoints = profile.civic_points + civicPointsToRefund;
        
        console.log(`[Withdrawal] Refunding eco_credits: ${ecoCreditsToRefund}, civic_points: ${civicPointsToRefund}`);
        
        const { error: profileUpdateError } = await supabase
          .from('profiles')
          .update({ 
            eco_credits: newEcoCredits,
            civic_points: newCivicPoints 
          })
          .eq('user_id', withdrawal.user_id);
        
        if (profileUpdateError) {
          console.error("[Withdrawal] Error updating profile:", profileUpdateError);
          throw new Error(`Failed to add points back: ${profileUpdateError.message}`);
        }
        
        console.log(`[Withdrawal] Successfully refunded ${withdrawal.amount} points to user ${withdrawal.user_id}`);
      }

      console.log(`[Withdrawal] Updating withdrawal record in database`);
      const { error } = await supabase
        .from("withdrawals")
        .update(updateData)
        .eq("id", id);

      if (error) {
        console.error("[Withdrawal] Error updating withdrawal record:", error);
        throw error;
      }
      
      console.log(`[Withdrawal] Withdrawal update complete`);
      toast.success(
        status === "completed" ? "Withdrawal completed and points deducted!" : 
        status === "rejected" ? "Withdrawal rejected and points refunded!" :
        "Withdrawal status updated successfully"
      );
      loadAdminData();
    } catch (error) {
      console.error("[Withdrawal] Error in updateWithdrawalStatus:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update withdrawal");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const filteredComplaints = civicComplaints.filter((complaint) => {
    const categoryMatch = selectedCategory === "all" || complaint.category === selectedCategory;
    const statusMatch = selectedStatus === "all" || complaint.status === selectedStatus;
    return categoryMatch && statusMatch;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-secondary">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-secondary">
      <nav className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Municipal Admin Dashboard</h1>
          </div>
          <div className="flex gap-2">
            <Button onClick={triggerAutoEscalation} variant="secondary" size="sm">
              Check Old Complaints
            </Button>
            <Button onClick={handleSignOut} variant="outline" size="sm">
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        <div className="grid gap-6 md:grid-cols-3 mb-8">
          <Card>
            <CardHeader>
              <CardTitle>Total Complaints</CardTitle>
              <CardDescription>All civic reports</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-4xl font-bold text-primary">{civicComplaints.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>EcoClassifier Submissions</CardTitle>
              <CardDescription>Waste classifications</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-4xl font-bold text-primary">{wasteSubmissions.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Pending Issues</CardTitle>
              <CardDescription>Awaiting action</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-4xl font-bold text-amber-500">
                {civicComplaints.filter(c => c.status === "submitted" || c.status === "in_progress").length}
              </p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="civic" className="space-y-6">
          <TabsList className="grid w-full max-w-3xl grid-cols-4">
            <TabsTrigger value="civic">CivicSense AI</TabsTrigger>
            <TabsTrigger value="smartcollect">SmartCollect AI</TabsTrigger>
            <TabsTrigger value="waste">EcoClassifier</TabsTrigger>
            <TabsTrigger value="withdrawals">Withdrawals</TabsTrigger>
          </TabsList>

          <TabsContent value="civic" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Filter Complaints</CardTitle>
                <div className="flex gap-4 mt-4">
                  <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      <SelectItem value="pothole">Pothole</SelectItem>
                      <SelectItem value="streetlight">Street Light</SelectItem>
                      <SelectItem value="garbage">Garbage</SelectItem>
                      <SelectItem value="drainage">Drainage</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="submitted">Submitted</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Priority</TableHead>
                      <TableHead>Image</TableHead>
                      <TableHead>Issue Type</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredComplaints.map((complaint) => (
                      <TableRow 
                        key={complaint.id}
                        className={complaint.escalated_at ? "bg-red-50 dark:bg-red-950/20 border-l-4 border-l-red-500" : ""}
                      >
                        <TableCell>
                          {complaint.escalated_at ? (
                            <Badge variant="destructive" className="font-bold">
                              🚨 P{complaint.priority}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-sm">Normal</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <img 
                            src={complaint.image_url} 
                            alt="Issue" 
                            className="h-16 w-16 object-cover rounded"
                          />
                        </TableCell>
                        <TableCell className="font-medium">{complaint.issue_type}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{complaint.category}</Badge>
                        </TableCell>
                        <TableCell className="text-sm">{complaint.assigned_department}</TableCell>
                        <TableCell>
                          <Badge 
                            variant={
                              complaint.status === "resolved" ? "default" : 
                              complaint.status === "in_progress" ? "secondary" : 
                              "outline"
                            }
                          >
                            {complaint.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {new Date(complaint.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={complaint.status}
                            onValueChange={(value) => updateComplaintStatus(complaint.id, value as "submitted" | "in_progress" | "resolved" | "rejected")}
                          >
                            <SelectTrigger className="w-[140px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="submitted">Submitted</SelectItem>
                              <SelectItem value="in_progress">In Progress</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="smartcollect" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Trash Collection Requests</CardTitle>
                <CardDescription>Manage pickup requests and award credits</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Image</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Credits</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {trashCollections.map((collection) => (
                      <TableRow key={collection.id}>
                        <TableCell>
                          <img 
                            src={collection.image_url} 
                            alt="Trash bag" 
                            className="h-16 w-16 object-cover rounded"
                          />
                        </TableCell>
                        <TableCell className="text-sm">
                          {collection.location_lat && collection.location_lng 
                            ? `${collection.location_lat.toFixed(4)}, ${collection.location_lng.toFixed(4)}`
                            : "No location"}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant={
                              collection.status === "completed" ? "default" : 
                              collection.status === "collected" ? "secondary" : 
                              "outline"
                            }
                          >
                            {collection.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {collection.credits_pending ? (
                            <Badge variant="outline" className="bg-yellow-500/20">
                              Pending
                            </Badge>
                          ) : (
                            <span className="text-primary font-semibold flex items-center gap-1">
                              <Coins className="h-4 w-4" />
                              {collection.credits_awarded}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {new Date(collection.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Select
                              value={collection.status}
                              onValueChange={(value) => updateCollectionStatus(collection.id, value)}
                            >
                              <SelectTrigger className="w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="scheduled">Scheduled</SelectItem>
                                <SelectItem value="collected">Collected</SelectItem>
                                <SelectItem value="completed">Completed</SelectItem>
                              </SelectContent>
                            </Select>
                            {collection.credits_pending && (
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  placeholder="Credits"
                                  className="w-20 px-2 py-1 text-sm border rounded"
                                  id={`credits-${collection.id}`}
                                  defaultValue="30"
                                />
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    const input = document.getElementById(`credits-${collection.id}`) as HTMLInputElement;
                                    const credits = parseInt(input?.value || "0");
                                    if (credits > 0) {
                                      updateCollectionStatus(
                                        collection.id, 
                                        "completed", 
                                        credits,
                                        `🎉 Great job! Your recyclables have been processed. You earned ${credits} EcoCredits!`
                                      );
                                    } else {
                                      toast.error("Please enter a valid credit amount");
                                    }
                                  }}
                                >
                                  <Coins className="h-4 w-4 mr-1" />
                                  Award
                                </Button>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="waste" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Waste Classifications</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Image</TableHead>
                      <TableHead>Waste Type</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Recyclability</TableHead>
                      <TableHead>Credits</TableHead>
                      <TableHead>Verified</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                     {wasteSubmissions.map((submission) => (
                      <TableRow key={submission.id}>
                         <TableCell>
                           <img 
                             src={submission.marked_image_url || submission.image_url} 
                             alt="Waste" 
                             className="h-16 w-16 object-cover rounded cursor-pointer hover:opacity-80"
                             onClick={() => {
                               setSelectedWasteSubmission(submission);
                               setShowWasteDialog(true);
                             }}
                           />
                         </TableCell>
                        <TableCell className="font-medium">{submission.waste_type}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{submission.category}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant={submission.recyclability === "recyclable" ? "default" : "outline"}
                          >
                            {submission.recyclability}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-primary font-semibold">
                          {submission.credits_earned}
                        </TableCell>
                        <TableCell>
                          {submission.verified ? "✓" : "—"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {new Date(submission.created_at).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="withdrawals" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Withdrawal Requests</CardTitle>
                <CardDescription>Manage user withdrawal requests</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User ID</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Payment Method</TableHead>
                      <TableHead>Payment Details</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {withdrawals.map((withdrawal) => (
                      <TableRow key={withdrawal.id}>
                        <TableCell className="text-xs font-mono">
                          {withdrawal.user_id.substring(0, 8)}...
                        </TableCell>
                        <TableCell className="font-semibold">
                          {withdrawal.amount} Points
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {withdrawal.payment_method.toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm max-w-xs">
                          {withdrawal.payment_method === "upi" && (
                            <span>UPI: {withdrawal.payment_details.upiId}</span>
                          )}
                          {withdrawal.payment_method === "bank" && (
                            <div className="text-xs">
                              <div>{withdrawal.payment_details.bankName}</div>
                              <div>A/C: {withdrawal.payment_details.accountNumber}</div>
                              <div>IFSC: {withdrawal.payment_details.ifscCode}</div>
                            </div>
                          )}
                          {withdrawal.payment_method === "other" && (
                            <span className="text-xs">{withdrawal.payment_details.details}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant={
                              withdrawal.status === "completed" ? "default" : 
                              withdrawal.status === "processing" ? "secondary" : 
                              withdrawal.status === "rejected" ? "destructive" :
                              "outline"
                            }
                          >
                            {withdrawal.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {new Date(withdrawal.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <Select
                            value={withdrawal.status}
                            onValueChange={(value) => {
                              let notes = withdrawal.admin_notes || "";
                              if (value === "completed") {
                                notes = "Payment processed successfully";
                              } else if (value === "rejected") {
                                notes = "Withdrawal request rejected";
                              }
                              updateWithdrawalStatus(withdrawal.id, value, notes);
                            }}
                          >
                            <SelectTrigger className="w-[140px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="processing">Processing</SelectItem>
                              <SelectItem value="completed">Completed</SelectItem>
                              <SelectItem value="rejected">Rejected</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <Dialog open={showWasteDialog} onOpenChange={setShowWasteDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Waste Submission Details</DialogTitle>
          </DialogHeader>
          {selectedWasteSubmission && (
            <div className="space-y-4">
              <Carousel className="w-full">
                <CarouselContent>
                  {selectedWasteSubmission.marked_image_url && (
                    <CarouselItem>
                      <div className="space-y-2">
                        <p className="text-sm font-semibold text-center">AI Marked Image (Green = Recyclable, Red = Non-recyclable)</p>
                        <img 
                          src={selectedWasteSubmission.marked_image_url} 
                          alt="AI Marked Waste" 
                          className="w-full rounded-lg border-2 border-primary"
                        />
                      </div>
                    </CarouselItem>
                  )}
                  <CarouselItem>
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-center">Original Image</p>
                      <img 
                        src={selectedWasteSubmission.image_url} 
                        alt="Original Waste" 
                        className="w-full rounded-lg"
                      />
                    </div>
                  </CarouselItem>
                </CarouselContent>
                {selectedWasteSubmission.marked_image_url && (
                  <>
                    <CarouselPrevious />
                    <CarouselNext />
                  </>
                )}
              </Carousel>
              
              <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                <div>
                  <p className="text-sm text-muted-foreground">Waste Type</p>
                  <p className="font-semibold">{selectedWasteSubmission.waste_type}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Category</p>
                  <Badge variant="secondary">{selectedWasteSubmission.category}</Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Recyclability</p>
                  <Badge variant={selectedWasteSubmission.recyclability === "recyclable" ? "default" : "outline"}>
                    {selectedWasteSubmission.recyclability}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Credits Earned</p>
                  <p className="font-semibold text-primary">{selectedWasteSubmission.credits_earned}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Confidence Score</p>
                  <p className="font-semibold">{(selectedWasteSubmission.confidence_score * 100).toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Verified</p>
                  <p className="font-semibold">{selectedWasteSubmission.verified ? "✓ Yes" : "— No"}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Admin;
