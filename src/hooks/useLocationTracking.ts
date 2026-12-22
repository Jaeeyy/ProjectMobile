import { useCallback, useEffect, useRef } from 'react';
import {
  checkForegroundLocationPermission,
  getInitialBalancedPosition,
  LocationWatcherHandle,
  requestForegroundLocationPermission,
  startAdaptivePositionWatcher,
} from '@/services/locationService';
import { useLocationStore } from '@/store/useLocationStore';
import { computeAdaptiveDistanceInterval } from '@/utils/geofencing';
import { Coordinates } from '@/types/report';

export interface UseLocationTrackingOptions {
  /**
   * Jika true, hook meminta izin & memulai pemantauan saat layar peta dibuka
   * (sesuai Presentasi Week 9 Slide 3) dan menghentikannya saat layar ditutup.
   */
  autoStart?: boolean;
}

/**
 * Milestone 1 Deliverable 2 & Presentasi Week 9 Slide 3:
 * Custom Hook useLocationTracking dengan distanceInterval adaptif dan cleanup bebas memory leak.
 */
export function useLocationTracking(options?: UseLocationTrackingOptions) {
  const autoStart = options?.autoStart ?? true;

  // Precision Selectors (Zustand UDF)
  const coords = useLocationStore((s) => s.coords);
  const permissionStatus = useLocationStore((s) => s.permissionStatus);
  const canAskAgain = useLocationStore((s) => s.canAskAgain);
  const isTracking = useLocationStore((s) => s.isTracking);
  const isLoading = useLocationStore((s) => s.isLoading);
  const isSimulatedLocation = useLocationStore((s) => s.isSimulatedLocation);
  const adaptiveIntervalMeters = useLocationStore((s) => s.adaptiveIntervalMeters);
  const errorMessage = useLocationStore((s) => s.errorMessage);

  const setPermissionState = useLocationStore((s) => s.setPermissionState);
  const setLocation = useLocationStore((s) => s.setLocation);
  const setTracking = useLocationStore((s) => s.setTracking);
  const setLoading = useLocationStore((s) => s.setLoading);
  const setError = useLocationStore((s) => s.setError);
  const activateSimulatedCityCenter = useLocationStore(
    (s) => s.activateSimulatedCityCenter
  );

  const watcherRef = useRef<LocationWatcherHandle | null>(null);
  const attachWatcherRef = useRef<
    ((interval: number, expectedGen?: number) => Promise<void>) | null
  >(null);
  const currentIntervalRef = useRef<number>(20);
  const mountedRef = useRef<boolean>(true);
  const reconfiguringRef = useRef<boolean>(false);
  const trackingGenRef = useRef<number>(0);

  const stopTracking = useCallback(() => {
    trackingGenRef.current += 1;
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }
    if (mountedRef.current) {
      setTracking(false);
    }
  }, [setTracking]);

  const attachWatcher = useCallback(
    async (distanceInterval: number, expectedGen?: number) => {
      const activeGen =
        expectedGen !== undefined ? expectedGen : ++trackingGenRef.current;
      if (!mountedRef.current || activeGen !== trackingGenRef.current) return;

      if (watcherRef.current) {
        watcherRef.current.remove();
        watcherRef.current = null;
      }

      currentIntervalRef.current = distanceInterval;

      const handle = await startAdaptivePositionWatcher({
        distanceInterval,
        timeInterval: 5000,
        onLocation: (nextCoords: Coordinates) => {
          if (
            !mountedRef.current ||
            activeGen !== trackingGenRef.current ||
            useLocationStore.getState().isSimulatedLocation
          ) {
            return;
          }
          setLocation(nextCoords, false);

          const nextAdaptiveInterval = computeAdaptiveDistanceInterval(
            nextCoords.speed
          );
          if (
            nextAdaptiveInterval !== currentIntervalRef.current &&
            !reconfiguringRef.current &&
            attachWatcherRef.current
          ) {
            reconfiguringRef.current = true;
            void attachWatcherRef
              .current(nextAdaptiveInterval)
              .finally(() => {
                reconfiguringRef.current = false;
              });
          }
        },
        onError: (msg: string) => {
          if (!mountedRef.current || activeGen !== trackingGenRef.current) {
            return;
          }
          setError(msg);
        },
      });

      // Cegah race condition jika komponen sudah unmount atau berpindah ke mode Simulasi Kota saat Promise selesai
      if (
        !mountedRef.current ||
        activeGen !== trackingGenRef.current ||
        useLocationStore.getState().isSimulatedLocation
      ) {
        handle.remove();
        return;
      }

      watcherRef.current = handle;
      setTracking(true);
    },
    [setError, setLocation, setTracking]
  );

  useEffect(() => {
    attachWatcherRef.current = attachWatcher;
  }, [attachWatcher]);

  const requestAndStartTracking = useCallback(async () => {
    if (!mountedRef.current) return;
    const gen = ++trackingGenRef.current;
    setLoading(true);

    const perm = await requestForegroundLocationPermission();
    if (!mountedRef.current || gen !== trackingGenRef.current) return;

    setPermissionState({
      status: perm.status,
      canAskAgain: perm.canAskAgain,
      errorMessage: perm.errorMessage,
    });

    if (!perm.granted) {
      setLoading(false);
      setTracking(false);
      return;
    }

    try {
      const initialCoords = await getInitialBalancedPosition();
      if (!mountedRef.current || gen !== trackingGenRef.current) return;

      const initialInterval = computeAdaptiveDistanceInterval(
        initialCoords.speed
      );
      setLocation(initialCoords, false);
      setLoading(false);

      await attachWatcher(initialInterval, gen);
    } catch (err) {
      if (!mountedRef.current || gen !== trackingGenRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca posisi GPS terkini.';
      setError(msg);
      setTracking(false);
    }
  }, [
    attachWatcher,
    setError,
    setLoading,
    setLocation,
    setPermissionState,
    setTracking,
  ]);

  const refreshSinglePosition = useCallback(async () => {
    const check = await checkForegroundLocationPermission();
    if (!check.granted) {
      await requestAndStartTracking();
      return;
    }
    const gen = trackingGenRef.current;
    setLoading(true);
    try {
      const latest = await getInitialBalancedPosition();
      if (
        !mountedRef.current ||
        gen !== trackingGenRef.current ||
        useLocationStore.getState().isSimulatedLocation
      ) {
        return;
      }
      setLocation(latest, false);
      setLoading(false);
    } catch (err) {
      if (
        !mountedRef.current ||
        gen !== trackingGenRef.current ||
        useLocationStore.getState().isSimulatedLocation
      ) {
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal memperbarui titik GPS.'
      );
    }
  }, [requestAndStartTracking, setError, setLoading, setLocation]);

  const activateSimulatedLocation = useCallback(
    (customCoords?: Coordinates) => {
      stopTracking();
      activateSimulatedCityCenter(customCoords);
    },
    [activateSimulatedCityCenter, stopTracking]
  );

  // Jika mode simulasi diaktifkan dari layar lain (mis. CreateReportScreen), batalkan pembacaan/watcher GPS aktif
  useEffect(() => {
    if (isSimulatedLocation) {
      stopTracking();
    }
  }, [isSimulatedLocation, stopTracking]);

  useEffect(() => {
    mountedRef.current = true;
    if (autoStart) {
      void requestAndStartTracking();
    }
    return () => {
      mountedRef.current = false;
      trackingGenRef.current += 1;
      if (watcherRef.current) {
        watcherRef.current.remove();
        watcherRef.current = null;
      }
      setTracking(false);
    };
  }, [autoStart, requestAndStartTracking, setTracking]);

  return {
    coords,
    permissionStatus,
    canAskAgain,
    isTracking,
    isLoading,
    isSimulatedLocation,
    adaptiveIntervalMeters,
    errorMessage,
    requestAndStartTracking,
    refreshSinglePosition,
    stopTracking,
    activateSimulatedLocation,
  };
}
