import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useRole } from "@/hooks/useRole";
import { supabase } from "@/lib/supabase";
import { Loader2, Recycle, MapPin, Award, TrendingUp, ArrowLeft, Shield, DollarSign } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

interface Profile {
  full_name: string;
  email: string;
  eco_credits: number;
  civic_points: number;
}

interface WasteSubmission {
  id: string;
  waste_type: string;
  category: string;
  recyclability: string;
  credits_earned: number;
  created_at: string;
}

interface CivicComplaint {
  id: string;
  issue_type: string;
  category: string;
  status: string;
  points_earned: number;
  created_at: string;
}

interface Withdrawal {
  id: string;
  amount: number;
  payment_method: string;
  payment_details: any;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { isAdmin } = useRole();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wasteSubmissions, setWasteSubmissions] = useState<WasteSubmission[]>([]);
  const [civicComplaints, setCivicComplaints] = useState<CivicComplaint[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRedeemDialog, setShowRedeemDialog] = useState(false);
  const [redeemAmount, setRedeemAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "bank" | "other">("upi");
  const [paymentDetails, setPaymentDetails] = useState({
    upiId: "",
    bankName: "",
    accountNumber: "",
    ifscCode: "",
    otherDetails: ""
  });

  useEffect(() => {
    if (user) {
      loadDashboardData();
    }
  }, [user]);

  const loadDashboardData = async () => {
    try {
      // Load profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user?.id)
        .single();

      if (profileData) setProfile(profileData);

      // Load waste submissions
      const { data: wasteData } = await supabase
        .from('waste_submissions')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(5);

      if (wasteData) setWasteSubmissions(wasteData);

      // Load civic complaints
      const { data: civicData } = await supabase
        .from('civic_complaints')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(5);

      if (civicData) setCivicComplaints(civicData);

      // Load withdrawals
      const { data: withdrawalData } = await supabase
        .from('withdrawals')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (withdrawalData) setWithdrawals(withdrawalData);
    } catch (error) {
      console.error('Error loading dashboard:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const handleRedeemSubmit = async () => {
    const amount = parseInt(redeemAmount);
    const totalBalance = (profile?.eco_credits || 0) + (profile?.civic_points || 0);
    
    if (!amount || amount < 100) {
      toast.error("Minimum withdrawal amount is 100 Points");
      return;
    }

    if (amount > totalBalance) {
      toast.error("Insufficient balance");
      return;
    }

    let details = {};
    if (paymentMethod === "upi" && !paymentDetails.upiId) {
      toast.error("Please enter UPI ID");
      return;
    }
    if (paymentMethod === "bank" && (!paymentDetails.bankName || !paymentDetails.accountNumber || !paymentDetails.ifscCode)) {
      toast.error("Please fill all bank details");
      return;
    }
    if (paymentMethod === "other" && !paymentDetails.otherDetails) {
      toast.error("Please enter payment details");
      return;
    }

    if (paymentMethod === "upi") {
      details = { upiId: paymentDetails.upiId };
    } else if (paymentMethod === "bank") {
      details = {
        bankName: paymentDetails.bankName,
        accountNumber: paymentDetails.accountNumber,
        ifscCode: paymentDetails.ifscCode
      };
    } else {
      details = { details: paymentDetails.otherDetails };
    }

    try {
      // Calculate how much comes from eco_credits vs civic_points
      let ecoCreditsUsed = 0;
      let civicPointsUsed = 0;
      let remaining = amount;
      
      if ((profile?.eco_credits || 0) >= remaining) {
        ecoCreditsUsed = remaining;
      } else {
        ecoCreditsUsed = profile?.eco_credits || 0;
        remaining -= ecoCreditsUsed;
        civicPointsUsed = remaining;
      }

      const { error } = await supabase
        .from('withdrawals')
        .insert({
          user_id: user?.id,
          amount,
          payment_method: paymentMethod,
          payment_details: details,
          eco_credits_used: ecoCreditsUsed,
          civic_points_used: civicPointsUsed
        });

      if (error) throw error;

      toast.success("Withdrawal request submitted successfully!");
      setShowRedeemDialog(false);
      setRedeemAmount("");
      setPaymentDetails({
        upiId: "",
        bankName: "",
        accountNumber: "",
        ifscCode: "",
        otherDetails: ""
      });
      loadDashboardData();
    } catch (error) {
      console.error('Error submitting withdrawal:', error);
      toast.error("Failed to submit withdrawal request");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-primary/5 to-accent/5 p-4 md:p-8">
      <div className="container max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate("/")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Home
            </Button>
            <div>
              <h1 className="text-3xl md:text-4xl font-bold">Dashboard</h1>
              <p className="text-muted-foreground">Welcome back, {profile?.full_name || 'User'}!</p>
            </div>
          </div>
          <div className="flex gap-2">
            {isAdmin && (
              <Button variant="secondary" onClick={() => navigate("/admin")}>
                <Shield className="h-4 w-4 mr-2" />
                Admin Panel
              </Button>
            )}
            <Button variant="outline" onClick={handleSignOut}>
              Sign Out
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card className="border-2">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">EcoCredits</CardTitle>
              <Recycle className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{profile?.eco_credits || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">From waste classification</p>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">CivicPoints</CardTitle>
              <MapPin className="h-4 w-4 text-accent" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-accent">{profile?.civic_points || 0}</div>
              <p className="text-xs text-muted-foreground mt-1">From civic reports</p>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Waste Items</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{wasteSubmissions.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Classified</p>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">Reports</CardTitle>
              <Award className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{civicComplaints.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Issues reported</p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <div className="grid gap-6 md:grid-cols-2 mb-6">
          {/* Recent Waste Submissions */}
          <Card className="border-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Recycle className="h-5 w-5 text-primary" />
                Recent Waste
              </CardTitle>
              <CardDescription>Latest submissions</CardDescription>
            </CardHeader>
            <CardContent>
              {wasteSubmissions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No submissions yet
                </p>
              ) : (
                <div className="space-y-3">
                  {wasteSubmissions.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div>
                        <p className="font-medium text-sm">{item.waste_type}</p>
                        <div className="flex gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">{item.category}</Badge>
                        </div>
                      </div>
                      <p className="font-bold text-primary">+{item.credits_earned}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Civic Complaints */}
          <Card className="border-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5 text-accent" />
                Recent Reports
              </CardTitle>
              <CardDescription>Latest issues</CardDescription>
            </CardHeader>
            <CardContent>
              {civicComplaints.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No reports yet
                </p>
              ) : (
                <div className="space-y-3">
                  {civicComplaints.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div>
                        <p className="font-medium text-sm">{item.issue_type}</p>
                        <div className="flex gap-2 mt-1">
                          <Badge variant="secondary" className="text-xs">{item.category.replace('_', ' ')}</Badge>
                        </div>
                      </div>
                      <p className="font-bold text-accent">+{item.points_earned}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Redeem Points Section */}
        <Card className="border-2 bg-gradient-to-br from-green-500/10 to-green-500/5 mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Redeem Points
            </CardTitle>
            <CardDescription>Withdraw your earned points (Min: 100 points)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm text-muted-foreground">Available Balance</p>
                <p className="text-3xl font-bold text-primary">
                  {((profile?.eco_credits || 0) + (profile?.civic_points || 0))} Points
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {profile?.eco_credits || 0} EcoCredits + {profile?.civic_points || 0} CivicPoints
                </p>
              </div>
              <Dialog open={showRedeemDialog} onOpenChange={setShowRedeemDialog}>
                <DialogTrigger asChild>
                  <Button size="lg">
                    <DollarSign className="mr-2 h-4 w-4" />
                    Request Withdrawal
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Request Withdrawal</DialogTitle>
                    <DialogDescription>
                      Enter amount and payment details (Available: {((profile?.eco_credits || 0) + (profile?.civic_points || 0))} points)
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="amount">Amount (Points)</Label>
                      <Input
                        id="amount"
                        type="number"
                        placeholder="Minimum 100"
                        value={redeemAmount}
                        onChange={(e) => setRedeemAmount(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="method">Payment Method</Label>
                      <Select value={paymentMethod} onValueChange={(v: any) => setPaymentMethod(v)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="upi">UPI</SelectItem>
                          <SelectItem value="bank">Bank Transfer</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    {paymentMethod === "upi" && (
                      <div className="space-y-2">
                        <Label htmlFor="upiId">UPI ID</Label>
                        <Input
                          id="upiId"
                          placeholder="yourname@upi"
                          value={paymentDetails.upiId}
                          onChange={(e) => setPaymentDetails({...paymentDetails, upiId: e.target.value})}
                        />
                      </div>
                    )}
                    
                    {paymentMethod === "bank" && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="bankName">Bank Name</Label>
                          <Input
                            id="bankName"
                            value={paymentDetails.bankName}
                            onChange={(e) => setPaymentDetails({...paymentDetails, bankName: e.target.value})}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="accountNumber">Account Number</Label>
                          <Input
                            id="accountNumber"
                            value={paymentDetails.accountNumber}
                            onChange={(e) => setPaymentDetails({...paymentDetails, accountNumber: e.target.value})}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="ifscCode">IFSC Code</Label>
                          <Input
                            id="ifscCode"
                            value={paymentDetails.ifscCode}
                            onChange={(e) => setPaymentDetails({...paymentDetails, ifscCode: e.target.value})}
                          />
                        </div>
                      </>
                    )}
                    
                    {paymentMethod === "other" && (
                      <div className="space-y-2">
                        <Label htmlFor="otherDetails">Payment Details</Label>
                        <Textarea
                          id="otherDetails"
                          placeholder="Enter your payment details"
                          value={paymentDetails.otherDetails}
                          onChange={(e) => setPaymentDetails({...paymentDetails, otherDetails: e.target.value})}
                        />
                      </div>
                    )}
                  </div>
                  <DialogFooter>
                    <Button onClick={handleRedeemSubmit}>Submit Request</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {/* Withdrawal History */}
            {withdrawals.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold text-sm">Withdrawal History</h3>
                <div className="space-y-2">
                  {withdrawals.map((withdrawal) => (
                    <div key={withdrawal.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div>
                        <p className="font-medium text-sm">{withdrawal.amount} Points</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(withdrawal.created_at).toLocaleDateString()} • {withdrawal.payment_method.toUpperCase()}
                        </p>
                        {withdrawal.admin_notes && (
                          <p className="text-xs text-muted-foreground mt-1 italic">{withdrawal.admin_notes}</p>
                        )}
                      </div>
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
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Action Cards */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-2 bg-gradient-to-br from-primary/10 to-primary/5">
            <CardHeader>
              <CardTitle>Classify Waste</CardTitle>
              <CardDescription>Upload images and earn EcoCredits</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/waste-classify")} className="w-full">
                <Recycle className="mr-2 h-4 w-4" />
                Start Classifying
              </Button>
            </CardContent>
          </Card>

          <Card className="border-2 bg-gradient-to-br from-accent/10 to-accent/5">
            <CardHeader>
              <CardTitle>Report Civic Issues</CardTitle>
              <CardDescription>Help improve your community</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate("/civic-report")} variant="secondary" className="w-full bg-accent hover:bg-accent/90">
                <MapPin className="mr-2 h-4 w-4" />
                Report Issue
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
