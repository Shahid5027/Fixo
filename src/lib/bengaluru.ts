export interface BengaluruArea {
  id: string;
  name: string;
  addressSample: string;
  lat: number;
  lng: number;
}

export const BENGALURU_AREAS: BengaluruArea[] = [
  {
    id: "koramangala",
    name: "Koramangala",
    addressSample: "4th Block, 80 Feet Road, Koramangala, Bengaluru 560034",
    lat: 12.9352,
    lng: 77.6245,
  },
  {
    id: "hsr-layout",
    name: "HSR Layout",
    addressSample: "27th Main Road, Sector 1, HSR Layout, Bengaluru 560102",
    lat: 12.9121,
    lng: 77.6446,
  },
  {
    id: "btm-layout",
    name: "BTM Layout",
    addressSample: "16th Main Road, 2nd Stage, BTM Layout, Bengaluru 560076",
    lat: 12.9166,
    lng: 77.6101,
  },
  {
    id: "jayanagar",
    name: "Jayanagar",
    addressSample: "11th Main, 4th Block, Jayanagar, Bengaluru 560011",
    lat: 12.925,
    lng: 77.5938,
  },
  {
    id: "jp-nagar",
    name: "JP Nagar",
    addressSample: "24th Main, 5th Phase, JP Nagar, Bengaluru 560078",
    lat: 12.9063,
    lng: 77.5857,
  },
  {
    id: "indiranagar",
    name: "Indiranagar",
    addressSample: "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038",
    lat: 12.9784,
    lng: 77.6408,
  },
  {
    id: "banashankari",
    name: "Banashankari",
    addressSample: "80 Feet Road, 3rd Stage, Banashankari, Bengaluru 560085",
    lat: 12.9255,
    lng: 77.5468,
  },
  {
    id: "marathahalli",
    name: "Marathahalli",
    addressSample: "Outer Ring Road, Marathahalli, Bengaluru 560037",
    lat: 12.9591,
    lng: 77.6974,
  },
  {
    id: "whitefield",
    name: "Whitefield",
    addressSample: "ITPL Main Road, Whitefield, Bengaluru 560066",
    lat: 12.9698,
    lng: 77.75,
  },
  {
    id: "electronic-city",
    name: "Electronic City",
    addressSample: "Hosur Road, Phase 1, Electronic City, Bengaluru 560100",
    lat: 12.8452,
    lng: 77.6602,
  },
];

/**
 * Haversine distance in kilometers rounded to 1 decimal place.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function getAreaByName(areaName: string): BengaluruArea {
  return (
    BENGALURU_AREAS.find(
      (a) => a.name.toLowerCase() === areaName.trim().toLowerCase()
    ) ?? BENGALURU_AREAS[0]
  );
}
