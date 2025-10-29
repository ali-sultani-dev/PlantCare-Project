'use client'

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { User, LogOut } from "lucide-react";
import BottomDock from "@/components/BottomDock";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";

export default function ProfilePage() {
  const { user, loading, signOut } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  // Show loading while checking authentication
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Don't render anything if not authenticated (will redirect)
  if (!user) {
    return null;
  }

  const handleSignOut = async () => {
    try {
      const { error } = await signOut();
      if (error) throw error;
      toast({
        title: "Signed out",
        description: "You've been signed out successfully.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to sign out. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0 md:pl-64">
      <main className="container mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8">
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Profile</h1>
        </div>
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="bg-card border border-border p-6 md:p-8 text-center rounded-lg">
            <div className="w-20 h-20 md:w-24 md:h-24 bg-muted rounded-full mx-auto mb-4 flex items-center justify-center">
              <User className="h-10 w-10 md:h-12 md:w-12 text-muted-foreground" />
            </div>
            <h2 className="text-xl md:text-2xl font-semibold mb-1">Plant Enthusiast</h2>
            <p className="text-sm md:text-base text-muted-foreground">{user?.email}</p>
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <button 
              onClick={handleSignOut}
              className="w-full flex items-center gap-3 p-4 md:p-5 hover:bg-muted transition-colors text-destructive"
            >
              <LogOut className="h-5 w-5" />
              <span className="font-medium">Log Out</span>
            </button>
          </div>
        </div>
      </main>

      <BottomDock />
    </div>
  );
}
