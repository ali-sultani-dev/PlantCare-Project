import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Camera, Upload, Sparkles, Loader2 } from "lucide-react";
import { Plant } from "@/types/plant";
import { useToast } from "@/hooks/use-toast";

interface AddPlantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (plant: Omit<Plant, 'id' | 'createdAt'>) => void;
}

const AddPlantModal = ({ isOpen, onClose, onAdd }: AddPlantModalProps) => {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  
  // Additional plant care fields
  const [scientificName, setScientificName] = useState("");
  const [plantFamily, setPlantFamily] = useState("");
  const [optimalTemperature, setOptimalTemperature] = useState("");
  const [optimalHumidity, setOptimalHumidity] = useState("");
  const [optimalLight, setOptimalLight] = useState("");
  const [optimalSoilMoisture, setOptimalSoilMoisture] = useState("");
  const [wateringFrequency, setWateringFrequency] = useState("");
  const [careInstructions, setCareInstructions] = useState("");
  const [showCareDetails, setShowCareDetails] = useState(false);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onAdd({ 
        name, 
        description, 
        image: image || undefined,
        scientific_name: scientificName,
        plant_family: plantFamily,
        optimal_temperature: optimalTemperature,
        optimal_humidity: optimalHumidity,
        optimal_light: optimalLight,
        optimal_soil_moisture: optimalSoilMoisture,
        watering_frequency: wateringFrequency,
        care_instructions: careInstructions,
      });
      setName("");
      setDescription("");
      setImage("");
      setScientificName("");
      setPlantFamily("");
      setOptimalTemperature("");
      setOptimalHumidity("");
      setOptimalLight("");
      setOptimalSoilMoisture("");
      setWateringFrequency("");
      setCareInstructions("");
    }
  };

  const handleAIDetection = async () => {
    if (!image) {
      toast({
        title: "No image selected",
        description: "Please upload a plant image first.",
        variant: "destructive",
      });
      return;
    }

    setIsDetecting(true);
    try {
      const response = await fetch('/api/ai/detect-plant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name || undefined,
          description: description || undefined,
          imageBase64: image,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to detect plant');
      }

        const { plant } = await response.json();
        
        // Update form with AI-detected information
        setName(plant.name);
        setDescription(plant.description);
        setScientificName(plant.scientificName);
        setPlantFamily(plant.plantFamily);
        setOptimalTemperature(plant.optimalTemperature);
        setOptimalHumidity(plant.optimalHumidity);
        setOptimalLight(plant.optimalLight);
        setOptimalSoilMoisture(plant.optimalSoilMoisture);
        setWateringFrequency(plant.wateringFrequency);
        setCareInstructions(plant.careInstructions);
        setShowCareDetails(true); // Show care details after AI detection

      toast({
        title: "Plant detected! 🌱",
        description: `Found: ${plant.name} (${plant.scientificName})`,
      });

      // Automatically submit the form after successful AI detection
      setTimeout(() => {
        handleSubmit(new Event('submit') as any);
      }, 1000); // Small delay to show the success message
    } catch (error: any) {
      console.error('Detection error:', error);
      toast({
        title: "Detection failed",
        description: error.message || "Failed to detect plant. Please try again or add manually.",
        variant: "destructive",
      });
    } finally {
      setIsDetecting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Plant</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Plant Name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Monstera Deliciosa"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add notes about your plant..."
              rows={3}
            />
          </div>

          {/* AI-detected care information */}
          {(scientificName || plantFamily || optimalTemperature || optimalHumidity || optimalLight || optimalSoilMoisture || wateringFrequency || careInstructions) && (
            <div className="space-y-3 p-3 bg-green-50 border border-green-200 rounded-lg">
              <button
                type="button"
                onClick={() => setShowCareDetails(!showCareDetails)}
                className="flex items-center justify-between w-full text-left"
              >
                <h3 className="text-sm font-medium text-green-800">🌱 AI-Detected Care Information</h3>
                <span className="text-green-600 text-xs">
                  {showCareDetails ? '▼ Hide' : '▶ Show'} Details
                </span>
              </button>
              
              {showCareDetails && (
                <div className="space-y-3">
              
              <div className="grid grid-cols-2 gap-3">
                {scientificName && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Scientific Name</Label>
                    <Input
                      value={scientificName}
                      onChange={(e) => setScientificName(e.target.value)}
                      className="text-xs"
                      placeholder="Scientific name"
                    />
                  </div>
                )}
                
                {plantFamily && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Plant Family</Label>
                    <Input
                      value={plantFamily}
                      onChange={(e) => setPlantFamily(e.target.value)}
                      className="text-xs"
                      placeholder="Plant family"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {optimalTemperature && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Temperature</Label>
                    <Input
                      value={optimalTemperature}
                      onChange={(e) => setOptimalTemperature(e.target.value)}
                      className="text-xs"
                      placeholder="e.g., 18-24°C"
                    />
                  </div>
                )}
                
                {optimalHumidity && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Humidity</Label>
                    <Input
                      value={optimalHumidity}
                      onChange={(e) => setOptimalHumidity(e.target.value)}
                      className="text-xs"
                      placeholder="e.g., 40-60%"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {optimalLight && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Light</Label>
                    <Input
                      value={optimalLight}
                      onChange={(e) => setOptimalLight(e.target.value)}
                      className="text-xs"
                      placeholder="e.g., Bright indirect light"
                    />
                  </div>
                )}
                
                {optimalSoilMoisture && (
                  <div className="space-y-1">
                    <Label className="text-xs text-green-700">Soil Moisture</Label>
                    <Input
                      value={optimalSoilMoisture}
                      onChange={(e) => setOptimalSoilMoisture(e.target.value)}
                      className="text-xs"
                      placeholder="e.g., Keep soil evenly moist"
                    />
                  </div>
                )}
              </div>

              {wateringFrequency && (
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Watering Frequency</Label>
                  <Input
                    value={wateringFrequency}
                    onChange={(e) => setWateringFrequency(e.target.value)}
                    className="text-xs"
                    placeholder="e.g., Every 3-5 days"
                  />
                </div>
              )}

              {careInstructions && (
                <div className="space-y-1">
                  <Label className="text-xs text-green-700">Care Instructions</Label>
                  <Textarea
                    value={careInstructions}
                    onChange={(e) => setCareInstructions(e.target.value)}
                    className="text-xs"
                    rows={2}
                    placeholder="Care tips and instructions..."
                  />
                </div>
              )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Plant Image</Label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => document.getElementById('file-upload')?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                Upload
              </Button>
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => document.getElementById('camera-upload')?.click()}
              >
                <Camera className="h-4 w-4 mr-2" />
                Camera
              </Button>
            </div>
            <input
              id="file-upload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
            />
            <input
              id="camera-upload"
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleImageUpload}
            />
            {image && (
              <img src={image} alt="Preview" className="w-full h-32 object-cover mt-2" />
            )}
          </div>

          <div className="space-y-3 pt-4">
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" className="flex-1">
                Add Plant
              </Button>
            </div>
            
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">Or</span>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              onClick={handleAIDetection}
              disabled={isDetecting || !imageFile}
              className="w-full"
            >
              {isDetecting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Detecting Plant...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-2" />
                  Detect & Add with AI
                </>
              )}
            </Button>
            {!imageFile && (
              <p className="text-xs text-muted-foreground text-center">
                Upload a plant image first to enable AI detection
              </p>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddPlantModal;
