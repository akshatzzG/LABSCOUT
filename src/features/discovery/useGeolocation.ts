import { useCallback, useEffect, useRef, useState } from 'react';

export type Coordinates = {
  lat: number;
  lng: number;
};

export type LocationStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unsupported';

/**
 * Explicit, user-initiated location lookup.
 *
 * Distance sorting is useful but the browser prompt is intrusive, so nothing
 * asks for a location on page load. The visitor presses "Use my location", and
 * the coordinates live only in this component's memory — they are sent to the
 * read-only search RPC and never stored.
 */
export function useGeolocation() {
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const request = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unsupported');
      setMessage('This browser does not provide a location. Choose a locality instead.');
      return;
    }

    setStatus('requesting');
    setMessage(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!mounted.current) return;
        setCoordinates({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setStatus('granted');
      },
      (error) => {
        if (!mounted.current) return;
        setCoordinates(null);
        setStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'idle');
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was denied. Choose a locality instead, or allow location in your browser settings.'
            : 'We could not determine your location. Choose a locality instead.',
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  }, []);

  const clear = useCallback(() => {
    setCoordinates(null);
    setStatus('idle');
    setMessage(null);
  }, []);

  return { coordinates, status, message, request, clear };
}
