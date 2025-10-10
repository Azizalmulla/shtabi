"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LocationPromptPopup } from "./components/location-popup";

export default function Home() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [showLocationPopup, setShowLocationPopup] = useState<boolean>(false);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locationPopupDismissed, setLocationPopupDismissed] =
    useState<boolean>(false);
  const [locNotice, setLocNotice] = useState<string>("");

  const onSubmit: React.FormEventHandler<HTMLFormElement> = (e) => {
    e.preventDefault();
    const next = query.trim()
      ? `/ask?q=${encodeURIComponent(query.trim())}`
      : "/ask";
    router.push(next);
  };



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
      // Close popup if it's open
      setShowLocationPopup(false);
    } catch (err) {
      setLocNotice(
        "Location access denied — please allow to see places near you"
      );
    }
  }


  

  function handleLocationPopupEnable() {
    useMyLocation(false);
  }

  function handleLocationPopupDismiss() {
    setShowLocationPopup(false);
    setLocationPopupDismissed(true);
    try {
      localStorage.setItem("shtabi_location_popup_dismissed", "true");
    } catch {}
  }

  // Load stored location data on component mount
  useEffect(() => {
    try {
      const storedLocation = localStorage.getItem("shtabi_location");
      if (storedLocation) {
        const locationData = JSON.parse(storedLocation);
        // Check if stored location is not too old (e.g., less than 24 hours)
        const isLocationFresh = Date.now() - locationData.ts < 24 * 60 * 60 * 1000;
        if (isLocationFresh && locationData.lat && locationData.lng) {
          setOrigin({ lat: locationData.lat, lng: locationData.lng });
          setShowLocationPopup(false);
          return;
        }
      }
    } catch (error) {
      console.error("Error loading stored location:", error);
    }
    
    // If no valid stored location, check if popup should be shown
    if (!origin && !locationPopupDismissed) {
      try {
        const dismissed = localStorage.getItem("shtabi_location_popup_dismissed");
        if (dismissed === "true") {
          setLocationPopupDismissed(true);
        } else {
          setShowLocationPopup(true);
        }
      } catch {
        setShowLocationPopup(true);
      }
    }
  }, []);

  useEffect(() => {
    if (origin) {
      // If location is enabled, clear the dismissal flag so popup can show again if location is cleared
      try {
        localStorage.removeItem("shtabi_location_popup_dismissed");
      } catch {}
    }
  }, [origin]);





  return (
    <main className="page">
      {showLocationPopup && (
        <LocationPromptPopup
          onEnableLocation={handleLocationPopupEnable}
          onDismiss={handleLocationPopupDismiss}
          isRequestingLocation={false}
        />
      )}
      <div className="center">
        <div className="brand">
          <span className="brandTitle">shtabi</span>
        </div>

        <form
          className="inputWrap"
          onSubmit={onSubmit}
          role="search"
          aria-label="Ask Shtabi"
        >
          <input
            className="queryInput"
            type="text"
            inputMode="text"
            placeholder="Where to go, what to do..."
            aria-label="Ask Shtabi"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <button className="arrowButton" type="submit" aria-label="Submit">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M5 12h12m0 0-5-5m5 5-5 5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </form>
      </div>
    </main>
  );
}
