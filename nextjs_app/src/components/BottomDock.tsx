'use client'

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sprout, Cpu, User } from "lucide-react";

const BottomDock = () => {
  const pathname = usePathname();
  
  const isActive = (path: string) => pathname === path;
  
  return (
    <>
      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border z-50">
        <div className="flex justify-around items-center h-16 px-4">
          <Link
            href="/plants"
            className={`flex flex-col items-center gap-1 px-4 py-2 transition-colors ${
              isActive("/plants") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Sprout className="h-6 w-6" />
            <span className="text-xs font-medium">Plants</span>
          </Link>
          
          <Link
            href="/devices"
            className={`flex flex-col items-center gap-1 px-4 py-2 transition-colors ${
              isActive("/devices") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Cpu className="h-6 w-6" />
            <span className="text-xs font-medium">Devices</span>
          </Link>
          
          <Link
            href="/profile"
            className={`flex flex-col items-center gap-1 px-4 py-2 transition-colors ${
              isActive("/profile") ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <User className="h-6 w-6" />
            <span className="text-xs font-medium">Profile</span>
          </Link>
        </div>
      </nav>

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:block fixed left-0 top-0 bottom-0 w-64 bg-card border-r border-border z-50">
        <div className="p-6">
          <h2 className="text-2xl font-bold text-primary flex items-center gap-2">
            <Sprout className="h-7 w-7" />
            PlantCare
          </h2>
        </div>
        
        <nav className="px-3 space-y-1">
          <Link
            href="/plants"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive("/plants") 
                ? "bg-primary text-primary-foreground" 
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Sprout className="h-5 w-5" />
            <span className="font-medium">My Plants</span>
          </Link>
          
          <Link
            href="/devices"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive("/devices") 
                ? "bg-primary text-primary-foreground" 
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <Cpu className="h-5 w-5" />
            <span className="font-medium">My Devices</span>
          </Link>
          
          <Link
            href="/profile"
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
              isActive("/profile") 
                ? "bg-primary text-primary-foreground" 
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            <User className="h-5 w-5" />
            <span className="font-medium">Profile</span>
          </Link>
        </nav>
      </aside>
    </>
  );
};

export default BottomDock;
