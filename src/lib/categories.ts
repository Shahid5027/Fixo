import { ServiceCategory, ServiceCategoryId } from "@/types/fixo";

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  {
    id: "electrical-services",
    name: "Electrical Services",
    shortDesc: "Fans, wiring, MCBs, switches, sockets & lighting",
    iconName: "Zap",
    typicalPriceRange: "₹250–₹900",
    typicalDuration: "30–60 mins",
  },
  {
    id: "plumbing",
    name: "Plumbing",
    shortDesc: "Leaking taps, blocked drains, pipes & bathroom fittings",
    iconName: "Droplets",
    typicalPriceRange: "₹300–₹1,100",
    typicalDuration: "40–75 mins",
  },
  {
    id: "carpentry",
    name: "Carpentry",
    shortDesc: "Door hinges, furniture repair, locks & shelving",
    iconName: "Hammer",
    typicalPriceRange: "₹350–₹1,200",
    typicalDuration: "45–90 mins",
  },
  {
    id: "ac-repair",
    name: "AC Repair",
    shortDesc: "Low cooling, water leakage, gas check & servicing",
    iconName: "Wind",
    typicalPriceRange: "₹500–₹1,800",
    typicalDuration: "60–90 mins",
  },
  {
    id: "refrigerator-repair",
    name: "Refrigerator Repair",
    shortDesc: "Cooling issues, compressor noise & thermostat faults",
    iconName: "ThermometerSnowflake",
    typicalPriceRange: "₹450–₹1,600",
    typicalDuration: "45–90 mins",
  },
  {
    id: "cleaning-services",
    name: "Cleaning Services",
    shortDesc: "Deep kitchen, bathroom, sofa & apartment cleaning",
    iconName: "Sparkles",
    typicalPriceRange: "₹500–₹2,200",
    typicalDuration: "90–180 mins",
  },
  {
    id: "junk-cleaning",
    name: "Junk Cleaning",
    shortDesc: "Bulk waste clearance, old furniture & debris removal",
    iconName: "Trash2",
    typicalPriceRange: "₹600–₹2,500",
    typicalDuration: "60–120 mins",
  },
  {
    id: "painting",
    name: "Painting",
    shortDesc: "Wall touch-ups, dampness patches & room repainting",
    iconName: "PaintRoller",
    typicalPriceRange: "₹700–₹3,500",
    typicalDuration: "120–240 mins",
  },
  {
    id: "pest-control",
    name: "Pest Control",
    shortDesc: "Cockroach, termite, ant & mosquito treatment",
    iconName: "Bug",
    typicalPriceRange: "₹750–₹2,400",
    typicalDuration: "60–120 mins",
  },
  {
    id: "welding",
    name: "Welding",
    shortDesc: "Gate hinges, grills, railings & metal fabrication",
    iconName: "Flame",
    typicalPriceRange: "₹500–₹2,000",
    typicalDuration: "60–120 mins",
  },
  {
    id: "software-help",
    name: "Software Help",
    shortDesc: "OS setup, Wi-Fi router config, malware & backup",
    iconName: "Laptop",
    typicalPriceRange: "₹350–₹1,200",
    typicalDuration: "30–60 mins",
  },
  {
    id: "hardware-help",
    name: "Hardware Help",
    shortDesc: "Laptop screen, keyboard, SSD upgrade & printer setup",
    iconName: "Cpu",
    typicalPriceRange: "₹450–₹1,800",
    typicalDuration: "45–90 mins",
  },
  {
    id: "emergency-nurse",
    name: "Emergency Nurse",
    shortDesc: "Wound dressing, vitals check, IV care & post-op support",
    iconName: "HeartPulse",
    typicalPriceRange: "₹500–₹1,500",
    typicalDuration: "30–60 mins",
  },
  {
    id: "car-washing",
    name: "Car Washing",
    shortDesc: "Doorstep exterior foam wash & interior vacuuming",
    iconName: "Car",
    typicalPriceRange: "₹350–₹950",
    typicalDuration: "45–75 mins",
  },
];

export const CATEGORY_MAP: Record<ServiceCategoryId, ServiceCategory> =
  Object.fromEntries(SERVICE_CATEGORIES.map((c) => [c.id, c])) as Record<
    ServiceCategoryId,
    ServiceCategory
  >;

export function getCategoryName(id: ServiceCategoryId): string {
  return CATEGORY_MAP[id]?.name ?? id;
}
