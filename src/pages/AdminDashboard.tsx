import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useRole } from "@/hooks/useRole";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, ArrowLeft, MapPin, Calendar, User } from "lucide-react";
import { toast } from "sonner";

interface CivicComplaint {
  id: string;
  issue_type: string;
  category: string;
  status: string;
  description: string;
  image_url: string;
  assigned_department: string;
  confidence_score: number;
  points_earned: number;
  location_lat: number | null;
  location_lng: number | null;
  created_at: string;
  user_id: string;
  escalated_at: string | null;
  priority: number;
}

interface WasteSubmission {
  id: string;
  waste_type: string;
  category: string;
  recyclability: string;
  image_url: string;
  confidence_score: number;
  credits_earned: number;
  verified: boolean;
  location_lat: number | null;
  location_lng: number | null;
  created_at: string;
  user_id: string;
}

const AdminDashboard = () => {
  const { isAdmin, loading: roleLoading } = useRole();
  const navigate = useNavigate();
  const [civicComplaints, setCivicComplaints] = useState<CivicComplaint[]>([]);
  const [wasteSubmissions, setWasteSubmissions] = useState<WasteSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  useEffect(() => {
    if (!roleLoading && !isAdmin) {
      navigate("/dashboard");
      toast.error("Access denied. Admin privileges required.");
    }
  }, [isAdmin, roleLoading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
    }
  }, [isAdmin]);

  const loadAdminData = async () => {
    try {
      setLoading(true);

      const [complaintsResult, submissionsResult] = await Promise.all([
        supabase
          .from("civic_complaints")
          .select("*"),
        supabase
          .from("waste_submissions")
          .select("*")
          .order("created_at", { ascending: false }),
      ]);

      if (complaintsResult.error) throw complaintsResult.error;
      if (submissionsResult.error) throw submissionsResult.error;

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

  const updateComplaintStatus = async (id: string, newStatus: string) => {
    try {
      const { error } = await supabase
        .from("civic_complaints")
        .update({ status: newStatus as "submitted" | "in_progress" | "resolved" | "rejected" })
        .eq("id", id);

      if (error) throw error;

      setCivicComplaints(prev =>
        prev.map(c => (c.id === id ? { ...c, status: newStatus } : c))
      );
      toast.success("Status updated successfully");
    } catch (error) {
      console.error("Error updating status:", error);
      toast.error("Failed to update status");
    }
  };

  if (roleLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const filteredComplaints = civicComplaints.filter(c => {
    const matchesCategory = categoryFilter === "all" || c.category === categoryFilter;
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    return matchesCategory && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive"> = {
      submitted: "default",
      in_progress: "secondary",
      resolved: "secondary",
      rejected: "destructive",
    };
    return <Badge variant={variants[status] || "default"}>{status.replace("_", " ")}</Badge>;
  };

  const getCategoryBadge = (category: string) => {
    return <Badge variant="outline">{category}</Badge>;
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold">Municipal Admin Dashboard</h1>
              <p className="text-muted-foreground">Manage civic complaints and waste submissions</p>
            </div>
          </div>
          <Button onClick={triggerAutoEscalation} variant="secondary">
            Check Old Complaints
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Total Complaints</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{civicComplaints.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {civicComplaints.filter(c => c.status === "submitted").length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">In Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {civicComplaints.filter(c => c.status === "in_progress").length}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Resolved</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {civicComplaints.filter(c => c.status === "resolved").length}
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="complaints" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="complaints">Civic Complaints</TabsTrigger>
            <TabsTrigger value="waste">Waste Submissions</TabsTrigger>
          </TabsList>

          <TabsContent value="complaints">
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <CardTitle>Civic Complaints</CardTitle>
                    <CardDescription>View and manage all civic issue reports</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by category" />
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
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="submitted">Submitted</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="rejected">Rejected</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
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
                    {filteredComplaints.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground">
                          No complaints found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredComplaints.map((complaint) => (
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
                              alt={complaint.issue_type}
                              className="w-16 h-16 object-cover rounded"
                            />
                          </TableCell>
                          <TableCell className="font-medium">{complaint.issue_type}</TableCell>
                          <TableCell>{getCategoryBadge(complaint.category)}</TableCell>
                          <TableCell>{complaint.assigned_department}</TableCell>
                          <TableCell>{getStatusBadge(complaint.status)}</TableCell>
                          <TableCell>
                            {new Date(complaint.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={complaint.status}
                              onValueChange={(value) => updateComplaintStatus(complaint.id, value)}
                            >
                              <SelectTrigger className="w-[140px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="submitted">Submitted</SelectItem>
                                <SelectItem value="in_progress">In Progress</SelectItem>
                                <SelectItem value="resolved">Resolved</SelectItem>
                                <SelectItem value="rejected">Rejected</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="waste">
            <Card>
              <CardHeader>
                <CardTitle>Waste Submissions</CardTitle>
                <CardDescription>View all waste classification submissions</CardDescription>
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
                    {wasteSubmissions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground">
                          No waste submissions found
                        </TableCell>
                      </TableRow>
                    ) : (
                      wasteSubmissions.map((submission) => (
                        <TableRow key={submission.id}>
                          <TableCell>
                            <img
                              src={submission.image_url}
                              alt={submission.waste_type}
                              className="w-16 h-16 object-cover rounded"
                            />
                          </TableCell>
                          <TableCell className="font-medium">{submission.waste_type}</TableCell>
                          <TableCell>{getCategoryBadge(submission.category)}</TableCell>
                          <TableCell>
                            <Badge
                              variant={submission.recyclability === "recyclable" ? "default" : "secondary"}
                            >
                              {submission.recyclability}
                            </Badge>
                          </TableCell>
                          <TableCell>{submission.credits_earned}</TableCell>
                          <TableCell>
                            {submission.verified ? (
                              <Badge variant="default">Verified</Badge>
                            ) : (
                              <Badge variant="secondary">Pending</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {new Date(submission.created_at).toLocaleDateString()}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminDashboard;
