import Link from "next/link";
import { Plant } from "@/types/plant";
import { ImageIcon } from "lucide-react";

interface PlantCardProps {
  plant: Plant;
}

const PlantCard = ({ plant }: PlantCardProps) => {
  return (
    <Link
      href={`/plants/${plant.id}`}
      className="block bg-card border border-border overflow-hidden hover:shadow-lg transition-all hover:scale-[1.02] rounded-lg"
    >
      <div className="flex gap-4 p-4 md:flex-col md:gap-0">
        {plant.image ? (
          <img
            src={plant.image}
            alt={plant.name}
            className="w-20 h-20 object-cover bg-muted md:w-full md:h-48 rounded md:rounded-none md:rounded-t-lg"
          />
        ) : (
          <div className="w-20 h-20 bg-muted flex items-center justify-center md:w-full md:h-48 rounded md:rounded-none md:rounded-t-lg">
            <ImageIcon className="h-8 w-8 md:h-16 md:w-16 text-muted-foreground" />
          </div>
        )}
        
        <div className="flex-1 min-w-0 md:p-4">
          <h3 className="font-semibold text-lg md:text-xl mb-1 truncate">{plant.name}</h3>
          <p className="text-sm md:text-base text-muted-foreground line-clamp-2">
            {plant.description}
          </p>
        </div>
      </div>
    </Link>
  );
};

export default PlantCard;
