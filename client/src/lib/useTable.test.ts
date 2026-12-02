import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useTable } from './useTable';

interface Row {
  id: string;
  name: string;
  quantity: number;
}

const rows: Row[] = [
  { id: '1', name: 'Pallets', quantity: 4 },
  { id: '2', name: 'aluminium', quantity: 12 },
  { id: '3', name: 'Steel', quantity: 8 },
  { id: '4', name: 'boxes', quantity: 0 },
];

describe('useTable', () => {
  it('sorts numeric and string columns in both directions', () => {
    const { result } = renderHook(() => useTable(rows, 'quantity', 10));

    expect(result.current.sorted.map((row) => row.id)).toEqual(['2', '3', '1', '4']);

    act(() => result.current.toggleSort('quantity'));
    expect(result.current.sorted.map((row) => row.id)).toEqual(['4', '1', '3', '2']);

    act(() => result.current.toggleSort('name'));
    expect(result.current.sorted.map((row) => row.name)).toEqual(['aluminium', 'boxes', 'Pallets', 'Steel']);
  });

  it('paginates, resets page when sorting, and clamps out-of-range pages', () => {
    const { result, rerender } = renderHook(
      ({ currentRows }: { currentRows: Row[] }) => useTable(currentRows, 'quantity', 1),
      { initialProps: { currentRows: rows } },
    );

    expect(result.current.pageCount).toBe(4);
    expect(result.current.paged).toHaveLength(1);

    act(() => result.current.setPage(3));
    expect(result.current.page).toBe(3);

    act(() => result.current.toggleSort('name'));
    expect(result.current.page).toBe(1);

    act(() => result.current.setPage(4));
    rerender({ currentRows: rows.slice(0, 1) });
    expect(result.current.page).toBe(1);
    expect(result.current.pageCount).toBe(1);
  });
});
