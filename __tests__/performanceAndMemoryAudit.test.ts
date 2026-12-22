import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import * as Location from 'expo-location';
import {
  FRAME_BUDGET_MS,
  generateSyntheticReports,
  runSpatialFrameBudgetAudit,
} from '@/utils/performanceProfiler';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { useReactiveReportFilter } from '@/hooks/useReactiveReportFilter';
import { useLocationStore } from '@/store/useLocationStore';
import { useReportStore } from '@/store/useReportStore';
import {
  DEFAULT_CITY_CENTER,
  INITIAL_DUMMY_REPORTS,
} from '@/data/dummyReports';

function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

describe('Milestone 5 — 16-Millisecond Mandate Profiling & Zero Memory Leak Audit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLocationStore.getState().resetLocationStore();
    useReportStore.getState().resetReportStoreForTest(INITIAL_DUMMY_REPORTS);
  });

  it('menjalankan seluruh komputasi spasial & filter pipeline (250 laporan) di bawah 16.67 ms (60 FPS Mandate)', () => {
    const dataset = generateSyntheticReports(250, DEFAULT_CITY_CENTER);
    expect(dataset).toHaveLength(250);
    // Pastikan generator deterministik
    expect(generateSyntheticReports(5, DEFAULT_CITY_CENTER)).toEqual(
      generateSyntheticReports(5, DEFAULT_CITY_CENTER)
    );

    const summary = runSpatialFrameBudgetAudit(250, DEFAULT_CITY_CENTER);
    expect(summary.frameBudgetMs).toBe(FRAME_BUDGET_MS);
    expect(summary.steps).toHaveLength(5);
    expect(summary.maxStepMs).toBeLessThan(FRAME_BUDGET_MS);
    expect(summary.totalMs).toBeLessThan(FRAME_BUDGET_MS);
    expect(summary.withinBudget).toBe(true);
  });

  it('useLocationTracking membersihkan watcher dan mereset isTracking saat unmount (Zero Memory Leak)', async () => {
    const removeMock = jest.fn();
    (Location.watchPositionAsync as jest.Mock).mockResolvedValueOnce({
      remove: removeMock,
    });

    function Harness() {
      useLocationTracking({ autoStart: true });
      return null;
    }

    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
      await flushPromises();
    });

    expect(useLocationStore.getState().isTracking).toBe(true);
    expect(removeMock).not.toHaveBeenCalled();

    await act(async () => {
      renderer?.unmount();
    });

    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(useLocationStore.getState().isTracking).toBe(false);
  });

  it('useLocationTracking langsung memanggil remove() jika komponen unmount sebelum watchPositionAsync resolve', async () => {
    const removeMock = jest.fn();
    let resolveWatcher!: (handle: { remove: () => void }) => void;

    (Location.watchPositionAsync as jest.Mock).mockImplementationOnce(
      () =>
        new Promise<{ remove: () => void }>((resolve) => {
          resolveWatcher = resolve;
        })
    );

    function Harness() {
      useLocationTracking({ autoStart: true });
      return null;
    }

    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
      await flushPromises();
    });

    // Unmount ketika promise watchPositionAsync masih pending
    await act(async () => {
      renderer?.unmount();
    });

    // Resolve promise setelah unmount -> handle wajib segera di-remove agar tidak bocor
    await act(async () => {
      resolveWatcher({ remove: removeMock });
      await flushPromises();
    });

    expect(removeMock).toHaveBeenCalledTimes(1);
    expect(useLocationStore.getState().isTracking).toBe(false);
  });

  it('useLocationTracking menyesuaikan distanceInterval adaptif ke 10 m saat berjalan kaki dan membersihkan watcher lama', async () => {
    const firstRemove = jest.fn();
    const secondRemove = jest.fn();
    let capturedCallback!: (loc: {
      coords: {
        latitude: number;
        longitude: number;
        accuracy: number;
        speed: number;
      };
      timestamp: number;
    }) => void;

    (Location.watchPositionAsync as jest.Mock)
      .mockImplementationOnce(async (_opts, cb) => {
        capturedCallback = cb;
        return { remove: firstRemove };
      })
      .mockImplementationOnce(async () => ({ remove: secondRemove }));

    function Harness() {
      useLocationTracking({ autoStart: true });
      return null;
    }

    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
      await flushPromises();
    });

    expect(Location.watchPositionAsync).toHaveBeenCalledTimes(1);
    expect(
      (Location.watchPositionAsync as jest.Mock).mock.calls[0][0]
        .distanceInterval
    ).toBe(20);

    // Simulasikan pengguna mulai berjalan kaki (1.4 m/s -> distanceInterval adaptif 10 m)
    await act(async () => {
      capturedCallback({
        coords: {
          latitude: -7.9665,
          longitude: 112.6327,
          accuracy: 8,
          speed: 1.4,
        },
        timestamp: Date.now(),
      });
      await flushPromises();
    });

    expect(firstRemove).toHaveBeenCalledTimes(1);
    expect(Location.watchPositionAsync).toHaveBeenCalledTimes(2);
    expect(
      (Location.watchPositionAsync as jest.Mock).mock.calls[1][0]
        .distanceInterval
    ).toBe(10);
    expect(useLocationStore.getState().adaptiveIntervalMeters).toBe(10);

    await act(async () => {
      renderer?.unmount();
    });

    expect(secondRemove).toHaveBeenCalledTimes(1);
    expect(useLocationStore.getState().isTracking).toBe(false);
  });

  it('useReactiveReportFilter memutus subscription RxJS dengan bersih saat unmount', async () => {
    const consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    let lastObservedCount = 0;

    function Harness() {
      const { filteredReports } = useReactiveReportFilter();
      lastObservedCount = filteredReports.length;
      return null;
    }

    let renderer: TestRenderer.ReactTestRenderer | null = null;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(Harness));
      await flushPromises();
    });

    expect(lastObservedCount).toBe(INITIAL_DUMMY_REPORTS.length);

    await act(async () => {
      renderer?.unmount();
    });

    const countAtUnmount = lastObservedCount;

    // Dorong perubahan filter setelah unmount — tidak boleh menyebabkan update atau error React
    await act(async () => {
      useReportStore.getState().setSearchQuery('Dago Atas');
      await new Promise((resolve) => setTimeout(resolve, 320));
    });

    const unexpectedErrors = consoleErrorSpy.mock.calls.filter(
      (args) =>
        !String(args[0] ?? '').includes('react-test-renderer is deprecated')
    );

    expect(lastObservedCount).toBe(countAtUnmount);
    expect(unexpectedErrors).toEqual([]);
    consoleErrorSpy.mockRestore();
  });
});
