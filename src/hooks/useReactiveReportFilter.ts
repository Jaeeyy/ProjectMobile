import { useEffect, useMemo, useRef, useState } from 'react';
import { CivicReportWithDistance } from '@/types/report';
import {
  createReportFilterPipeline,
  executeReportFilter,
  ReportFilterPipeline,
} from '@/services/searchPipeline';
import { useReportStore } from '@/store/useReportStore';
import { useLocationStore } from '@/store/useLocationStore';

/**
 * Milestone 3 Deliverable 1:
 * Hook reaktif yang menghubungkan state pencarian & filter Zustand ke RxJS Pipeline
 * (debounceTime -> distinctUntilChanged -> switchMap) dengan cleanup sempurna saat unmount.
 */
export function useReactiveReportFilter() {
  // Precision Selectors
  const reports = useReportStore((s) => s.reports);
  const searchQuery = useReportStore((s) => s.searchQuery);
  const selectedCategory = useReportStore((s) => s.selectedCategory);
  const radiusFilterKm = useReportStore((s) => s.radiusFilterKm);
  const statusFilter = useReportStore((s) => s.statusFilter);
  const userLocation = useLocationStore((s) => s.coords);

  const initialComputed = useMemo(
    () =>
      executeReportFilter({
        query: searchQuery,
        category: selectedCategory,
        radiusKm: radiusFilterKm,
        statusFilter,
        reports,
        userLocation,
      }),
    // Hanya dipakai untuk nilai awal sinkron pertama kali render agar UI tidak berkedip kosong
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [filteredReports, setFilteredReports] =
    useState<CivicReportWithDistance[]>(initialComputed);
  const [isFiltering, setIsFiltering] = useState<boolean>(false);

  const pipelineRef = useRef<ReportFilterPipeline | null>(null);

  useEffect(() => {
    const initialCriteria = {
      query: searchQuery,
      category: selectedCategory,
      radiusKm: radiusFilterKm,
      statusFilter,
      reports,
      userLocation,
    };
    const pipeline = createReportFilterPipeline({
      debounceMs: 260,
      initialCriteria,
    });
    pipelineRef.current = pipeline;

    const resultsSub = pipeline.results$.subscribe((nextResults) => {
      setFilteredReports(nextResults);
    });
    const statusSub = pipeline.isFiltering$.subscribe((busy) => {
      setIsFiltering(busy);
    });

    // Dorong kriteria awal agar distinctUntilChanged merekam signature awal tanpa mengosongkan hasil
    pipeline.pushCriteria(initialCriteria);

    return () => {
      resultsSub.unsubscribe();
      statusSub.unsubscribe();
      pipeline.dispose();
      pipelineRef.current = null;
    };
    // Inisialisasi pipeline satu kali saat mount dan bersihkan saat unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pipelineRef.current?.pushCriteria({
      query: searchQuery,
      category: selectedCategory,
      radiusKm: radiusFilterKm,
      statusFilter,
      reports,
      userLocation,
    });
  }, [
    reports,
    searchQuery,
    selectedCategory,
    radiusFilterKm,
    statusFilter,
    userLocation,
  ]);

  return {
    filteredReports,
    isFiltering,
  };
}
