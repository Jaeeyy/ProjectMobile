import {
  BehaviorSubject,
  Observable,
  Subject,
  Subscription,
  of,
  timer,
} from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  filter,
  map,
  switchMap,
  tap,
} from 'rxjs/operators';
import {
  CivicReport,
  CivicReportWithDistance,
  Coordinates,
  RadiusFilterKm,
  ReportCategory,
  ReportStatus,
  REPORT_CATEGORIES,
} from '@/types/report';
import {
  enrichAndSortReportsByDistance,
  filterReportsByRadius,
} from '@/utils/haversine';

export interface ReportFilterCriteria {
  query: string;
  category: ReportCategory | 'semua';
  radiusKm: RadiusFilterKm;
  statusFilter: ReportStatus | 'semua';
  reports: CivicReport[];
  userLocation: Coordinates | null;
}

export interface ReportFilterPipeline {
  pushCriteria: (criteria: ReportFilterCriteria) => void;
  results$: Observable<CivicReportWithDistance[]>;
  isFiltering$: Observable<boolean>;
  dispose: () => void;
}

/**
 * Fungsi murni penapisan laporan (dipanggil di dalam operator RxJS switchMap).
 */
export function executeReportFilter(
  criteria: ReportFilterCriteria
): CivicReportWithDistance[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();

  // 1. Filter berdasarkan kategori, status, dan kata kunci pencarian
  const prefiltered = criteria.reports.filter((report) => {
    if (criteria.category !== 'semua' && report.category !== criteria.category) {
      return false;
    }

    if (
      criteria.statusFilter !== 'semua' &&
      report.status !== criteria.statusFilter
    ) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const categoryLabel =
        REPORT_CATEGORIES[report.category]?.label.toLowerCase() ?? '';
      const haystack = `${report.title} ${report.description} ${report.address} ${report.reporterName} ${categoryLabel}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });

  // 2. Hitung jarak Haversine & urutkan dari laporan terdekat
  const withDistance = enrichAndSortReportsByDistance(
    prefiltered,
    criteria.userLocation
  );

  // 3. Terapkan filter radius (1, 3, 5 km, atau Semua)
  return filterReportsByRadius(withDistance, criteria.radiusKm);
}

function buildCriteriaSignature(c: ReportFilterCriteria): string {
  const locSig = c.userLocation
    ? `${c.userLocation.latitude.toFixed(5)},${c.userLocation.longitude.toFixed(5)}`
    : 'noloc';
  const reportsSig = JSON.stringify(
    c.reports.map((r) => [
      r.id,
      r.title,
      r.description,
      r.category,
      r.severity,
      r.status,
      r.syncStatus,
      r.coordinates.latitude,
      r.coordinates.longitude,
      r.address,
      r.createdAt,
      r.reporterName,
      r.reporterMaskedNik ?? '',
      r.upvotes,
      r.photoUri ?? '',
      r.watermark?.watermarkedUri ?? '',
      r.watermark?.capturedAtIso ?? '',
      r.watermark?.latitude ?? null,
      r.watermark?.longitude ?? null,
      r.watermark?.accuracyMeters ?? null,
      r.watermark?.reporterMaskedNik ?? '',
    ])
  );
  return `${c.query.trim().toLowerCase()}::${c.category}::${String(
    c.radiusKm
  )}::${c.statusFilter}::${locSig}::${reportsSig}`;
}

/**
 * Milestone 3 Deliverable 1:
 * RxJS Pipeline dengan operator debounceTime, distinctUntilChanged, dan switchMap
 * untuk penapisan laporan warga secara reaktif tanpa membebani UI thread (16ms Mandate).
 * Menyediakan dispose() eksplisit untuk mencegah memory leak saat komponen unmount.
 */
export function createReportFilterPipeline(options?: {
  debounceMs?: number;
  asyncDelayMs?: number;
  initialCriteria?: ReportFilterCriteria;
}): ReportFilterPipeline {
  const debounceMs = options?.debounceMs ?? 280;
  const asyncDelayMs = options?.asyncDelayMs ?? 0;

  const safeExecuteFilter = (
    criteria: ReportFilterCriteria
  ): CivicReportWithDistance[] => {
    try {
      return executeReportFilter(criteria);
    } catch {
      return [];
    }
  };

  const initialCriteria = options?.initialCriteria;
  const initialResults = initialCriteria
    ? safeExecuteFilter(initialCriteria)
    : [];
  const initialSignature = initialCriteria
    ? buildCriteriaSignature(initialCriteria)
    : null;

  const criteriaSubject = new Subject<ReportFilterCriteria>();
  const resultsSubject = new BehaviorSubject<CivicReportWithDistance[]>(
    initialResults
  );
  const filteringSubject = new BehaviorSubject<boolean>(false);

  let lastEmittedSignature: string | null = initialSignature;
  let hasPendingDebounce = false;
  let isSwitchMapActive = false;

  const setFilteringState = (next: boolean) => {
    if (filteringSubject.getValue() !== next) {
      filteringSubject.next(next);
    }
  };

  const subscription: Subscription = criteriaSubject
    .pipe(
      map((criteria) => ({
        criteria,
        signature: buildCriteriaSignature(criteria),
      })),
      tap(({ signature }) => {
        hasPendingDebounce = true;
        if (signature !== lastEmittedSignature) {
          setFilteringState(true);
        }
      }),
      debounceTime(debounceMs),
      tap(({ signature }) => {
        hasPendingDebounce = false;
        if (signature === lastEmittedSignature && !isSwitchMapActive) {
          setFilteringState(false);
        }
      }),
      distinctUntilChanged(
        (prev, curr) => prev.signature === curr.signature
      ),
      filter(({ signature }) => signature !== lastEmittedSignature),
      switchMap(({ criteria, signature }) => {
        lastEmittedSignature = signature;
        isSwitchMapActive = true;
        setFilteringState(true);

        const source$ =
          asyncDelayMs > 0
            ? timer(asyncDelayMs).pipe(map(() => safeExecuteFilter(criteria)))
            : of(safeExecuteFilter(criteria));

        return source$.pipe(
          catchError(() => {
            return of<CivicReportWithDistance[]>([]);
          })
        );
      })
    )
    .subscribe({
      next: (filtered) => {
        isSwitchMapActive = false;
        resultsSubject.next(filtered);
        if (!hasPendingDebounce) {
          setFilteringState(false);
        }
      },
      error: () => {
        isSwitchMapActive = false;
        setFilteringState(false);
      },
    });

  return {
    pushCriteria(criteria: ReportFilterCriteria) {
      criteriaSubject.next(criteria);
    },
    results$: resultsSubject.asObservable(),
    isFiltering$: filteringSubject.asObservable(),
    dispose() {
      subscription.unsubscribe();
      criteriaSubject.complete();
      resultsSubject.complete();
      filteringSubject.complete();
    },
  };
}
