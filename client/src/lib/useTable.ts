import { useCallback, useMemo, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

const valueOf = (row: unknown, key: string): string | number => {
  const value = (row as Record<string, unknown>)[key];
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return value.toLowerCase();
  if (value instanceof Date) return value.getTime();
  return String(value);
};

export function useTable<T>(rows: T[], initialKey: string, pageSize = 8) {
  const [sortKey, setSortKey] = useState(initialKey);
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const left = valueOf(a, sortKey);
      const right = valueOf(b, sortKey);
      const compare = (): number =>
        typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left).localeCompare(String(right));
      return sortDir === 'asc' ? compare() : -compare();
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  const paged = useMemo(
    () => sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [sorted, currentPage, pageSize],
  );

  const toggleSort = useCallback((key: string): void => {
    setSortKey((currentKey) => {
      if (key === currentKey) {
        setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'));
        return currentKey;
      }
      setSortDir('asc');
      return key;
    });
    setPage(1);
  }, []);

  return {
    paged,
    sorted,
    total: sorted.length,
    page: currentPage,
    pageCount,
    setPage,
    sortKey,
    sortDir,
    toggleSort,
  };
}
