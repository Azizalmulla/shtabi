import { useEffect, useState } from "react";
import { Location, LocationData } from "../types/chat";

export function useLocation() {
  const [origin, setOrigin] = useState<Location | null>(null);
  const [locNotice, setLocNotice] = useState<string>("");

  // Load cached location (~5 minutes)
  useEffect(() => {
    try {
      const raw = localStorage.getItem("shtabi_location");
      if (!raw) return;
      const parsed: LocationData = JSON.parse(raw);
      if (
        parsed &&
        parsed.lat &&
        parsed.lng &&
        parsed.ts &&
        Date.now() - parsed.ts < 5 * 60 * 1000
      ) {
        setOrigin({ lat: parsed.lat, lng: parsed.lng });
      }
    } catch {}
  }, []);

  // Reset popup dismissal when location is cleared (for testing)
  useEffect(() => {
    if (origin) {
      // If location is enabled, clear the dismissal flag so popup can show again if location is cleared
      try {
        localStorage.removeItem("shtabi_location_popup_dismissed");
      } catch {}
    }
  }, [origin]);

  async function useMyLocation(refresh?: boolean) {
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: refresh ? 0 : 15000,
        });
      });
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setOrigin(next);
      setLocNotice("");
      try {
        localStorage.setItem(
          "shtabi_location",
          JSON.stringify({ ...next, ts: Date.now() })
        );
      } catch {}
    } catch (err) {
      setLocNotice(
        "Location access denied — please allow to see places near you"
      );
    }
  }

  return {
    origin,
    setOrigin,
    locNotice,
    setLocNotice,
    useMyLocation,
  };
}