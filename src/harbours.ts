export type Coordinates = { latitude: number; longitude: number }

export type Harbour = Coordinates & { id: string; name: string; district: string; state: string }

export const harbours: readonly Harbour[] = [
  { id: 'karwar', name: 'Karwar', district: 'Uttara Kannada', state: 'Karnataka', latitude: 14.81, longitude: 74.13 },
  { id: 'tadri', name: 'Tadri', district: 'Uttara Kannada', state: 'Karnataka', latitude: 14.52, longitude: 74.36 },
  { id: 'honnavar', name: 'Honnavar', district: 'Uttara Kannada', state: 'Karnataka', latitude: 14.28, longitude: 74.44 },
  { id: 'bhatkal', name: 'Bhatkal', district: 'Uttara Kannada', state: 'Karnataka', latitude: 13.97, longitude: 74.53 },
  { id: 'gangolli', name: 'Gangolli', district: 'Udupi', state: 'Karnataka', latitude: 13.65, longitude: 74.66 },
  { id: 'malpe', name: 'Malpe', district: 'Udupi', state: 'Karnataka', latitude: 13.35, longitude: 74.70 },
  { id: 'mangaluru', name: 'Mangaluru (Bunder)', district: 'Dakshina Kannada', state: 'Karnataka', latitude: 12.85, longitude: 74.83 },
  { id: 'cutbona', name: 'Cutbona', district: 'South Goa', state: 'Goa', latitude: 15.15, longitude: 73.95 },
  { id: 'vasco', name: 'Vasco (Kharewada)', district: 'South Goa', state: 'Goa', latitude: 15.40, longitude: 73.81 },
  { id: 'chapora', name: 'Chapora', district: 'North Goa', state: 'Goa', latitude: 15.61, longitude: 73.75 },
  { id: 'malvan', name: 'Malvan', district: 'Sindhudurg', state: 'Maharashtra', latitude: 16.06, longitude: 73.46 },
  { id: 'mirkarwada', name: 'Mirkarwada', district: 'Ratnagiri', state: 'Maharashtra', latitude: 17.00, longitude: 73.27 },
  { id: 'kozhikode', name: 'Beypore', district: 'Kozhikode', state: 'Kerala', latitude: 11.17, longitude: 75.81 },
  { id: 'kochi', name: 'Kochi (Thoppumpady)', district: 'Ernakulam', state: 'Kerala', latitude: 9.94, longitude: 76.26 },
  { id: 'neendakara', name: 'Neendakara', district: 'Kollam', state: 'Kerala', latitude: 8.94, longitude: 76.54 },
  { id: 'vizhinjam', name: 'Vizhinjam', district: 'Thiruvananthapuram', state: 'Kerala', latitude: 8.38, longitude: 76.99 },
  { id: 'veraval', name: 'Veraval', district: 'Gir Somnath', state: 'Gujarat', latitude: 20.90, longitude: 70.38 },
  { id: 'porbandar', name: 'Porbandar', district: 'Porbandar', state: 'Gujarat', latitude: 21.64, longitude: 69.60 },
  { id: 'thoothukudi', name: 'Thoothukudi', district: 'Thoothukkudi', state: 'Tamil Nadu', latitude: 8.80, longitude: 78.16 },
  { id: 'chennai', name: 'Chennai (Kasimedu)', district: 'Chennai', state: 'Tamil Nadu', latitude: 13.13, longitude: 80.30 },
  { id: 'visakhapatnam', name: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', latitude: 17.70, longitude: 83.30 },
  { id: 'paradip', name: 'Paradip', district: 'Jagatsinghapur', state: 'Odisha', latitude: 20.29, longitude: 86.70 },
  { id: 'petuaghat', name: 'Petuaghat', district: 'Purba Medinipur', state: 'West Bengal', latitude: 21.80, longitude: 87.89 },
]

export const defaultHarbour = harbours[0]

function distanceBetween(origin: Coordinates, destination: Coordinates): number {
  const radians = Math.PI / 180
  const latitudeHalf = (destination.latitude - origin.latitude) * radians / 2
  const longitudeHalf = (destination.longitude - origin.longitude) * radians / 2
  const haversine = Math.sin(latitudeHalf) ** 2 + Math.cos(origin.latitude * radians)
    * Math.cos(destination.latitude * radians) * Math.sin(longitudeHalf) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, haversine)))
}

export function findNearestHarbour(position: Coordinates): { harbour: Harbour; distanceKm: number } {
  return harbours.reduce((nearest, harbour) => {
    const distanceKm = distanceBetween(position, harbour)
    return distanceKm < nearest.distanceKm ? { harbour, distanceKm } : nearest
  }, { harbour: defaultHarbour, distanceKm: Infinity })
}
