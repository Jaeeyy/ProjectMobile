import { create } from 'zustand';
import { Coordinates } from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';
import { PermissionOutcomeStatus } from '@/services/locationService';
import { computeAdaptiveDistanceInterval } from '@/utils/geofencing';

export interface LocationState {
  coords: Coordinates | null;
  permissionStatus: PermissionOutcomeStatus;
  canAskAgain: boolean;
  isTracking: boolean;
  isLoading: boolean;
  isSimulatedLocation: boolean;
  adaptiveIntervalMeters: number;
  errorMessage: string | null;
  lastUpdatedAt: string | null;

  // UDF Actions
  setPermissionState: (params: {
    status: PermissionOutcomeStatus;
    canAskAgain: boolean;
    errorMessage?: string | null;
  }) => void;
  setLocation: (coords: Coordinates, isSimulated?: boolean) => void;
  setTracking: (isTracking: boolean) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (errorMessage: string | null) => void;
  activateSimulatedCityCenter: (customCoords?: Coordinates) => void;
  resetLocationStore: () => void;
}

export const useLocationStore = create<LocationState>((set) => ({
  coords: null,
  permissionStatus: 'undetermined',
  canAskAgain: true,
  isTracking: false,
  isLoading: false,
  isSimulatedLocation: false,
  adaptiveIntervalMeters: 20,
  errorMessage: null,
  lastUpdatedAt: null,

  setPermissionState: ({ status, canAskAgain, errorMessage = null }) =>
    set(() => ({
      permissionStatus: status,
      canAskAgain,
      errorMessage,
    })),

  setLocation: (coords, isSimulated = false) =>
    set(() => ({
      coords: { ...coords },
      isSimulatedLocation: isSimulated,
      adaptiveIntervalMeters: computeAdaptiveDistanceInterval(coords.speed),
      errorMessage: null,
      lastUpdatedAt: new Date().toISOString(),
    })),

  setTracking: (isTracking) =>
    set(() => ({
      isTracking,
    })),

  setLoading: (isLoading) =>
    set(() => ({
      isLoading,
    })),

  setError: (errorMessage) =>
    set(() => ({
      errorMessage,
      isLoading: false,
    })),

  activateSimulatedCityCenter: (customCoords) =>
    set(() => {
      const target = customCoords ?? DEFAULT_CITY_CENTER;
      return {
        coords: {
          ...target,
          timestamp: Date.now(),
        },
        isSimulatedLocation: true,
        adaptiveIntervalMeters: 20,
        errorMessage: null,
        isLoading: false,
        lastUpdatedAt: new Date().toISOString(),
      };
    }),

  resetLocationStore: () =>
    set(() => ({
      coords: null,
      permissionStatus: 'undetermined',
      canAskAgain: true,
      isTracking: false,
      isLoading: false,
      isSimulatedLocation: false,
      adaptiveIntervalMeters: 20,
      errorMessage: null,
      lastUpdatedAt: null,
    })),
}));
