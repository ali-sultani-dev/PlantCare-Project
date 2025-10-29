'use client'

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import BottomDock from "@/components/BottomDock";
import DeviceCard from "@/components/DeviceCard";
import AddDeviceModal from "@/components/AddDeviceModal";
import { useDevices } from "@/hooks/useDevices";
import { useAuth } from "@/hooks/useAuth";
import { Device } from "@/types/plant";
import { Cpu } from "lucide-react";

export default function DevicesPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { devices, loading, addDevice, refetch } = useDevices();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/');
    }
  }, [user, authLoading, router]);

  // Show loading while checking authentication
  if (authLoading) {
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

  const handleAddDevice = async (device: Omit<Device, 'id' | 'createdAt'>) => {
    const result = await addDevice(device);
    if (result.success) {
      setIsAddModalOpen(false);
    }
  };

  const handleModalClose = () => {
    setIsAddModalOpen(false);
    // Refresh the device list when modal closes (in case a device was added)
    refetch();
  };

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0 md:pl-64">
      <main className="container mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">My Devices</h1>
          <Button size="icon" className="md:h-10 md:w-10" onClick={() => setIsAddModalOpen(true)}>
            <Plus className="h-5 w-5" />
          </Button>
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : devices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 md:py-24 text-center">
            <Cpu className="h-16 w-16 md:h-24 md:w-24 text-muted-foreground mb-4" />
            <h2 className="text-xl md:text-2xl font-semibold mb-2">No devices yet</h2>
            <p className="text-muted-foreground mb-6 md:text-lg">Connect your first irrigation device!</p>
            <Button onClick={() => setIsAddModalOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Device
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {devices.map((device) => (
              <DeviceCard key={device.id} device={device} />
            ))}
          </div>
        )}
      </main>

      <AddDeviceModal
        isOpen={isAddModalOpen}
        onClose={handleModalClose}
        onAdd={handleAddDevice}
      />
      
      <BottomDock />
    </div>
  );
}
