"use client";

import React, { useEffect, useRef, useState } from 'react';

export interface ManualDataTableColumn<T> {
  title: string;
  value: (row: T) => string | number | null | undefined;
  render?: (row: T) => React.ReactNode;
  className?: string;
  sortKey?: string;
}

interface ManualDataTableProps<T> {
  data: T[];
  columns: ManualDataTableColumn<T>[];
  footer?: React.ReactNode;
  totalCount: number;
  page: number;
  pageSize: number;
  search: string;
  sortKey: string;
  sortDirection: 'asc' | 'desc';
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSearchChange: (search: string) => void;
  onSortChange: (sortKey: string, direction: 'asc' | 'desc') => void;
}

export default function ManualDataTable<T>({
  data,
  columns,
  footer,
  totalCount,
  page,
  pageSize,
  search,
  sortKey,
  sortDirection,
  onPageChange,
  onPageSizeChange,
  onSearchChange,
  onSortChange,
}: ManualDataTableProps<T>) {
  const [searchInput, setSearchInput] = useState(search);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const pageCount = Math.ceil(totalCount / pageSize);
  const firstItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, totalCount);

  useEffect(() => {
    if (!search) return;
    const frame = window.requestAnimationFrame(() => {
      const input = searchInputRef.current;
      if (!input) return;
      input.focus();
      const caretPosition = input.value.length;
      input.setSelectionRange(caretPosition, caretPosition);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [search]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (searchInput !== search) onSearchChange(searchInput);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [onSearchChange, search, searchInput]);

  const changeSort = (columnSortKey: string) => {
    const direction = sortKey === columnSortKey && sortDirection === 'asc' ? 'desc' : 'asc';
    onSortChange(columnSortKey, direction);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Tampilkan
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            aria-label="Jumlah baris per halaman"
            style={{ padding: '0.4rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', color: 'inherit' }}
          >
            {[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
          baris
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          Cari:
          <input
            ref={searchInputRef}
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari data..."
            aria-label="Cari data tabel"
            style={{ padding: '0.45rem 0.6rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', color: 'inherit' }}
          />
        </label>
      </div>

      <div className="table-container" style={{ border: 'none', overflowX: 'auto' }}>
        <table className="table display" style={{ width: '100%' }}>
          <thead>
            <tr>
              {columns.map((column) => {
                const columnSortKey = column.sortKey;
                const active = columnSortKey === sortKey;
                return (
                  <th
                    key={column.title}
                    className={column.className}
                    aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
                    style={{ cursor: columnSortKey ? 'pointer' : undefined, userSelect: 'none' }}
                  >
                    {columnSortKey ? (
                      <button
                        type="button"
                        onClick={() => changeSort(columnSortKey)}
                        style={{ border: 0, padding: 0, background: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
                      >
                        {column.title} <span aria-hidden="true">{active ? (sortDirection === 'asc' ? '▲' : '▼') : '↕'}</span>
                      </button>
                    ) : column.title}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {data.length > 0 ? data.map((row, rowIndex) => (
              <tr key={(page - 1) * pageSize + rowIndex}>
                {columns.map((column) => (
                  <td key={column.title} className={column.className}>
                    {column.render ? column.render(row) : column.value(row) ?? '-'}
                  </td>
                ))}
              </tr>
            )) : (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                  Tidak ada data yang cocok.
                </td>
              </tr>
            )}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
        <span>Menampilkan {firstItem}–{lastItem} dari {totalCount} data</span>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onPageChange(Math.max(page - 1, 1))}
            disabled={page <= 1}
            aria-label="Halaman sebelumnya"
            style={{ padding: '0.4rem 0.7rem' }}
          >
            Sebelumnya
          </button>
          <span style={{ alignSelf: 'center', padding: '0 0.35rem' }}>
            Halaman {pageCount === 0 ? 0 : page} dari {pageCount}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onPageChange(Math.min(page + 1, pageCount))}
            disabled={page >= pageCount}
            aria-label="Halaman berikutnya"
            style={{ padding: '0.4rem 0.7rem' }}
          >
            Berikutnya
          </button>
        </div>
      </div>
    </div>
  );
}
