import { useState } from "react";
import { Plus, Play, Pause, X, Clock, Droplet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSchedules } from "@/hooks/useSchedules";
import { useToast } from "@/hooks/use-toast";

interface WateringScheduleListProps {
  deviceId: string;
}

const WateringScheduleList = ({ deviceId }: WateringScheduleListProps) => {
  const { schedules, loading, createSchedule, deleteSchedule, toggleSchedule } = useSchedules({ deviceId });
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [frequency, setFrequency] = useState("1");
  const [frequencyUnit, setFrequencyUnit] = useState<'minutes' | 'hours' | 'days' | 'weeks'>("hours");
  const [duration, setDuration] = useState("30");
  const { toast } = useToast();

  const handleAddSchedule = async () => {
    try {
      await createSchedule({
        device_id: deviceId,
        frequency: parseInt(frequency),
        frequency_unit: frequencyUnit,
        duration: parseInt(duration),
        is_active: true,
      });

      setIsAddModalOpen(false);
      setFrequency("1");
      setFrequencyUnit("hours");
      setDuration("30");
      toast({
        title: "Schedule added",
        description: `Watering every ${frequency} ${frequencyUnit} for ${duration} seconds`,
      });
    } catch (e: any) {
      toast({
        title: "Error",
        description: e.message || "Failed to add schedule.",
        variant: "destructive",
      });
    }
  };

  const handleTogglePause = async (id: string, isActive: boolean) => {
    try {
      await toggleSchedule(id);
      toast({
        title: isActive ? "Schedule paused" : "Schedule resumed",
        description: `Watering schedule has been ${isActive ? 'paused' : 'resumed'}.`,
      });
    } catch (e: any) {
      toast({
        title: "Error",
        description: e.message || "Failed to update schedule.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteSchedule(id);
      toast({
        title: "Schedule removed",
        description: "Watering schedule has been deleted.",
      });
    } catch (e: any) {
      toast({
        title: "Error",
        description: e.message || "Failed to delete schedule.",
        variant: "destructive",
      });
    }
  };

  const formatLastExecuted = (lastExecuted?: string) => {
    if (!lastExecuted) return "Never";
    return new Date(lastExecuted).toLocaleString();
  };

  const formatFrequency = (val: number, unit: string) => {
    // Handle both singular (minute) and plural (minutes) forms from backend
    let unitText = unit;
    
    if (val === 1) {
      // If already singular (minute, hour, day, week), keep as is
      if (unit.endsWith('s')) {
        unitText = unit.slice(0, -1); // Remove 's' from plural
      }
    } else {
      // If plural needed and unit is singular, add 's'
      if (!unit.endsWith('s')) {
        unitText = unit + 's'; // Add 's' to make plural
      }
    }
    
    return `Every ${val} ${unitText}`;
  };

  return (
    <div className="bg-card border border-border p-4 md:p-6 rounded-lg">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-lg md:text-xl">Watering Schedules</h3>
        <Button size="sm" className="md:h-9 md:px-4" onClick={() => setIsAddModalOpen(true)}>
          <Plus className="h-4 w-4 mr-1" />
          Add
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
        </div>
      ) : schedules.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <Droplet className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No watering schedules configured</p>
          <p className="text-sm">Add a schedule to automate watering</p>
        </div>
      ) : (
        <div className="space-y-2 md:space-y-3">
          {(schedules || []).filter(Boolean).map((schedule) => (
            <div key={(schedule as any).id} className="flex items-center justify-between p-3 md:p-4 bg-muted rounded-lg">
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="font-medium md:text-lg">
                    {formatFrequency((schedule as any).frequency, (schedule as any).frequency_unit)}
                  </p>
                  <p className="text-xs md:text-sm text-muted-foreground">
                    Duration: {(schedule as any).duration}s • {(schedule as any).is_active ? "Active" : "Paused"} • Last: {formatLastExecuted((schedule as any).last_executed)}
                  </p>
                </div>
              </div>
              <div className="flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="hover:bg-background"
                  onClick={() => handleTogglePause((schedule as any).id, (schedule as any).is_active)}
                >
                  {!((schedule as any).is_active) ? (
                    <Play className="h-4 w-4" />
                  ) : (
                    <Pause className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="hover:bg-background"
                  onClick={() => handleDelete((schedule as any).id)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Watering Schedule</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="frequency">Frequency</Label>
              <Input
                id="frequency"
                type="number"
                min="1"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="unit">Unit</Label>
              <Select value={frequencyUnit} onValueChange={(v) => setFrequencyUnit(v as 'minutes' | 'hours' | 'days' | 'weeks')}>
                <SelectTrigger id="unit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="minutes">Minute(s)</SelectItem>
                  <SelectItem value="hours">Hour(s)</SelectItem>
                  <SelectItem value="days">Day(s)</SelectItem>
                  <SelectItem value="weeks">Week(s)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="duration">Pump Duration (seconds)</Label>
              <Input
                id="duration"
                type="number"
                min="1"
                max="300"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g., 30"
              />
              <p className="text-xs text-muted-foreground">
                How long the pump should run (1-300 seconds)
              </p>
            </div>

            <div className="flex gap-2 pt-4">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsAddModalOpen(false)} 
                className="flex-1"
              >
                Cancel
              </Button>
              <Button onClick={handleAddSchedule} className="flex-1">
                Add Schedule
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WateringScheduleList;
