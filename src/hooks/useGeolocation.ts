import { useCallback, useState } from "react";
import type { LatLng } from "@/lib/types";

const ERROR_MESSAGES: Record<number, string> = {
  1: "Izin lokasi ditolak. Ketuk peta untuk memilih titik secara manual.",
  2: "Lokasi tidak terdeteksi. Ketuk peta untuk memilih titik secara manual.",
  3: "Pencarian lokasi terlalu lama. Coba lagi atau pilih titik di peta.",
};

export function useGeolocation() {
  const [coords, setCoords] = useState<LatLng | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback((): Promise<LatLng | null> => {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
        const msg = "Perangkat ini tidak mendukung GPS. Ketuk peta untuk memilih titik.";
        setError(msg);
        resolve(null);
        return;
      }

      setLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const next = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setCoords(next);
          setAccuracy(position.coords.accuracy ?? null);
          setLoading(false);
          resolve(next);
        },
        (err) => {
          const msg = ERROR_MESSAGES[err.code] ?? ERROR_MESSAGES[2]!;
          setError(msg);
          setLoading(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
      );
    });
  }, []);

  return { coords, accuracy, loading, error, request, setError };
}