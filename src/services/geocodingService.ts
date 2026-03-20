
import { Coordinates } from '../types';

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
}

export const searchCityCoordinates = async (query: string): Promise<{ coords: Coordinates; name: string } | null> => {
  try {
    // Note: User-Agent header is often forbidden or unsafe in client-side fetch and can trigger CORS preflight issues.
    // Nominatim requires it, but for browser apps, we often have to rely on the browser's default or referer.
    // We remove the explicit header to avoid "Failed to fetch" due to browser security restrictions.
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`);

    if (!response.ok) throw new Error('Geocoding fetch failed');

    const data: NominatimResult[] = await response.json();

    if (data && data.length > 0) {
      return {
        coords: {
          latitude: parseFloat(data[0].lat),
          longitude: parseFloat(data[0].lon)
        },
        // Return full display name for disambiguation (e.g. "Paris, Texas, United States" vs "Paris, France")
        name: data[0].display_name
      };
    }
    return null;
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
};
