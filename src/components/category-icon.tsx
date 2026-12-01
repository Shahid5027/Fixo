import React from "react";
import {
  Bug,
  Car,
  Cpu,
  Droplets,
  Flame,
  Hammer,
  HeartPulse,
  Laptop,
  PaintRoller,
  Sparkles,
  ThermometerSnowflake,
  Trash2,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";
import { ServiceCategoryId } from "@/types/fixo";

const ICON_MAP: Record<ServiceCategoryId, React.ComponentType<{ className?: string }>> = {
  "electrical-services": Zap,
  plumbing: Droplets,
  carpentry: Hammer,
  "ac-repair": Wind,
  "refrigerator-repair": ThermometerSnowflake,
  "cleaning-services": Sparkles,
  "junk-cleaning": Trash2,
  painting: PaintRoller,
  "pest-control": Bug,
  welding: Flame,
  "software-help": Laptop,
  "hardware-help": Cpu,
  "emergency-nurse": HeartPulse,
  "car-washing": Car,
};

export function CategoryIcon({
  categoryId,
  className = "h-5 w-5",
}: {
  categoryId: ServiceCategoryId;
  className?: string;
}) {
  const Icon = ICON_MAP[categoryId] ?? Wrench;
  return <Icon className={className} />;
}
