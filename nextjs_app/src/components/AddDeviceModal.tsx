import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Device } from "@/types/plant";
import { useToast } from "@/hooks/use-toast";
import { DeviceService } from "@/services/deviceService";
import { useAuth } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

interface AddDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (device: Omit<Device, 'id' | 'createdAt'>) => void;
}

const AddDeviceModal = ({ isOpen, onClose, onAdd }: AddDeviceModalProps) => {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const { toast } = useToast();
  const { session } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      toast({
        title: "Missing information",
        description: "Please provide both device name and code.",
        variant: "destructive",
      });
      return;
    }

    if (!session) {
      toast({
        title: "Authentication required",
        description: "Please log in to connect devices.",
        variant: "destructive",
      });
      return;
    }

    setIsConnecting(true);
    try {
      console.log('🔌 Attempting to connect device:', { code: code.trim(), name: name.trim() });
      const result = await DeviceService.connectDevice({
        deviceCode: code.trim(),
        deviceName: name.trim()
      }, session?.access_token);
      console.log('📡 Device connection result:', result);

      if (result.success && result.device) {
        toast({
          title: "Device connected!",
          description: `${result.device.name} has been successfully connected.`,
        });
        
        // Reset form
        setName("");
        setCode("");
        onClose();
      } else {
        const errorMessage = DeviceService.getErrorMessage(result.code, result.message);
        toast({
          title: "Connection failed",
          description: errorMessage,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Error connecting device:', error);
      toast({
        title: "Connection failed",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Connect Device</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Device Code Entry */}
          <div className="space-y-2">
            <Label htmlFor="device-code">Device Code</Label>
            <Input
              id="device-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter device code (e.g., ABCD-1234)"
              required
              disabled={isConnecting}
            />
            <p className="text-xs text-muted-foreground">
              Enter the device code shown on your irrigation device
            </p>
          </div>

          {/* Device Name */}
          <div className="space-y-2">
            <Label htmlFor="device-name">Device Name</Label>
            <Input
              id="device-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Garden Irrigator"
              required
              disabled={isConnecting}
            />
            <p className="text-xs text-muted-foreground">
              Give your device a friendly name for easy identification
            </p>
          </div>

          <div className="flex gap-2 pt-4">
            <Button 
              type="button" 
              variant="outline" 
              onClick={onClose} 
              className="flex-1"
              disabled={isConnecting}
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              className="flex-1"
              disabled={isConnecting || !name.trim() || !code.trim()}
            >
              {isConnecting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Connecting...
                </>
              ) : (
                'Connect Device'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddDeviceModal;
