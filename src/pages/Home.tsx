import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNavigate } from "react-router-dom";
import { Recycle, MapPin, Award, Leaf, LogIn, LayoutDashboard, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const Home = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-primary/10 to-accent/10">
      {/* Header */}
      <header className="container mx-auto px-4 py-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Leaf className="h-6 w-6 text-primary" />
            <span className="font-bold text-xl">EcoCivic AI</span>
          </div>
          <div className="flex gap-2">
            {user ? (
              <Button onClick={() => navigate("/dashboard")}>
                <LayoutDashboard className="mr-2 h-4 w-4" />
                Dashboard
              </Button>
            ) : (
              <Button onClick={() => navigate("/auth")}>
                <LogIn className="mr-2 h-4 w-4" />
                Sign In
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <div className="container mx-auto px-4 pt-12 pb-12">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="flex justify-center mb-6">
            <div className="p-4 rounded-full bg-primary/10">
              <Leaf className="h-12 w-12 text-primary" />
            </div>
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            EcoCivic AI
          </h1>
          <p className="text-xl text-muted-foreground mb-8">
            Revolutionizing waste management and civic engagement through AI-powered solutions
          </p>
          <div className="flex gap-4 justify-center flex-wrap">
            <Button size="lg" onClick={() => navigate("/waste-classify")}>
              <Recycle className="mr-2 h-5 w-5" />
              Classify Waste
            </Button>
            <Button size="lg" variant="secondary" onClick={() => navigate("/civic-report")} className="bg-accent hover:bg-accent/90">
              <MapPin className="mr-2 h-5 w-5" />
              Report Issue
            </Button>
          </div>
        </div>

        {/* Features Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          <Card className="border-2 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="p-2 rounded-lg bg-primary/10 w-fit">
                <Recycle className="h-6 w-6 text-primary" />
              </div>
              <CardTitle>EcoClassifier AI</CardTitle>
              <CardDescription>AI-powered waste classification</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Upload images of waste items and get instant AI classification with recycling instructions. Earn EcoCredits for each submission.
              </p>
              <Button variant="outline" onClick={() => navigate("/waste-classify")} className="w-full">
                Try Now
              </Button>
            </CardContent>
          </Card>

          <Card className="border-2 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="p-2 rounded-lg bg-accent/10 w-fit">
                <MapPin className="h-6 w-6 text-accent" />
              </div>
              <CardTitle>CivicSense AI</CardTitle>
              <CardDescription>Report civic issues instantly</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Capture and report potholes, garbage overflow, broken lights, and more. AI automatically categorizes and routes to the right department.
              </p>
              <Button variant="outline" onClick={() => navigate("/civic-report")} className="w-full">
                Report Now
              </Button>
            </CardContent>
          </Card>

          <Card className="border-2 hover:shadow-lg transition-shadow">
            <CardHeader>
              <div className="p-2 rounded-lg bg-green-500/10 w-fit">
                <Trash2 className="h-6 w-6 text-green-600" />
              </div>
              <CardTitle>SmartCollect AI</CardTitle>
              <CardDescription>Request recyclable pickup</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Request pickup for your filled recyclable bags. Municipal services will collect and process them, and you'll earn exciting rewards!
              </p>
              <Button variant="outline" onClick={() => navigate(user ? "/smart-collect" : "/auth")} className="w-full">
                Request Pickup
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* How It Works */}
        <Card className="border-2">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">How It Works</CardTitle>
            <CardDescription>Four simple steps to make a difference</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 text-center">
              <div>
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4 text-primary font-bold text-xl">
                  1
                </div>
                <h3 className="font-semibold mb-2">Capture</h3>
                <p className="text-sm text-muted-foreground">
                  Take a photo of waste or civic issue
                </p>
              </div>
              <div>
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4 text-primary font-bold text-xl">
                  2
                </div>
                <h3 className="font-semibold mb-2">AI Analysis</h3>
                <p className="text-sm text-muted-foreground">
                  Our AI instantly classifies and categorizes
                </p>
              </div>
              <div>
                <div className="w-12 h-12 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4 text-accent font-bold text-xl">
                  3
                </div>
                <h3 className="font-semibold mb-2">CivicSense</h3>
                <p className="text-sm text-muted-foreground">
                  Report issues automatically routed to departments
                </p>
              </div>
              <div>
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4 text-primary font-bold text-xl">
                  4
                </div>
                <h3 className="font-semibold mb-2">Earn & Impact</h3>
                <p className="text-sm text-muted-foreground">
                  Get rewards and make real impact
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Home;
