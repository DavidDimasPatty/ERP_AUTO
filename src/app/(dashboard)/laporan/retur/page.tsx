"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { exportToCSV } from '@/lib/exportExcel';
import ManualDataTable from '@/components/ManualDataTable';

const PRINT_STYLE = `
@media print {
  @page {
    size: A4 landscape;
    margin: 10mm;
  }

  * {
    box-sizing: border-box !important;
  }

  aside, header, nav, .no-print { display: none !important; }

  html, body, #root, .app-container, .main-content, main {
    all: unset !important;
    display: block !important;
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    color: #000 !important;
    transform: none !important;
  }

  .card { border: none !important; box-shadow: none !important; padding: 0 !important; background: #fff !important; }
  .report-view { display: none !important; }

  .print-section {
    display: block !important;
    width: 100% !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 0 !important;
  }

  .print-header { display: block !important; margin-bottom: 1.2rem; border-bottom: 2px solid #000; padding-bottom: 0.5rem; }
  .print-header h1 { font-size: 1.4rem !important; margin: 0 !important; color: #000 !important; }

  .table {
    width: 100% !important;
    table-layout: auto !important;
    border-collapse: collapse !important;
  }
  .table th, .table td { border: 1px solid #000 !important; padding: 0.4rem 0.5rem !important; color: #000 !important; font-size: 0.8rem !important; }
  .table th { background-color: #f0f0f0 !important; font-weight: 700; }
  .table tfoot tr td { background-color: #e8e8e8 !important; font-weight: 700; }
}

.print-section { display: none; }
.print-header { display: none; }
`;
export default function ReturReport() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);
  const [data, setData] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [reportTotals, setReportTotals] = useState({ total_items: 0, total_quantity: 0 });
  const [loading, setLoading] = useState(false);
  const [outputLoading, setOutputLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [printData, setPrintData] = useState<any[] | null>(null);
  const [printRequested, setPrintRequested] = useState(false);
  const [printDate, setPrintDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  useEffect(() => {
    setPrintDate(
      new Date().toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
      })
    );
  }, []);
  const getField = (item: any, key: string) => {
    switch (key) {
      case 'sales_return_number': return item.sales_return_number || item.salesReturnNumber || '';
      case 'date': return item.date || item.return_datetime || '';
      case 'sales_number': return item.sales_number || item.salesNumber || '';
      case 'customer': return item.customer || item.customer_name || item.customer_name_snapshot || '';
      case 'operator': return item.operator || item.created_by_name_snapshot || '';
      case 'total_items': return Number(item.total_items || 0);
      case 'total_quantity': return Number(item.total_quantity || 0);
      case 'status': return item.status || item.return_status || '';
      case 'reason': return item.reason || item.return_reason || '';
      default: return item[key] || '';
    }
  };

  const fetchReport = useCallback(async (signal: AbortSignal) => {
    if (signal.aborted) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('start', appliedRange?.start ?? '');
      params.set('end', appliedRange?.end ?? '');
      params.set('page', String(page));
      params.set('pageSize', String(pageSize));
      params.set('search', search);
      params.set('sortBy', sortKey);
      params.set('sortDirection', sortDirection);
      const res = await fetch(`/api/laporan/retur?${params}`, { signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memuat laporan retur.');
      setData(json.data);
      setTotalCount(json.totalCount);
      setReportTotals(json.totals);
      setReportError('');
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setData([]);
      setTotalCount(0);
      setReportTotals({ total_items: 0, total_quantity: 0 });
      setReportError(error instanceof Error ? error.message : 'Gagal memuat laporan retur.');
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [appliedRange, page, pageSize, search, sortKey, sortDirection]);

  useEffect(() => {
    if (!appliedRange) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => void fetchReport(controller.signal), 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [appliedRange, fetchReport]);

  const handleShowReport = () => {
    if (!start && !end) return;
    if (start && end && start > end) {
      setReportError('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }
    setReportError('');
    setLoading(true);
    setPage(1);
    setAppliedRange({ start, end });
  };

  const handleClearFilters = () => {
    setStart('');
    setEnd('');
    setAppliedRange(null);
    setData([]);
    setTotalCount(0);
    setReportTotals({ total_items: 0, total_quantity: 0 });
    setPrintData(null);
    setPrintRequested(false);
    setReportError('');
    setPage(1);
    setSearch('');
  };

  const handlePageChange = useCallback((value: number) => {
    setLoading(true);
    setPage(value);
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setLoading(true);
    setSearch(value);
    setPage(1);
  }, []);

  const handlePageSizeChange = useCallback((value: number) => {
    setLoading(true);
    setPageSize(value);
    setPage(1);
  }, []);

  const handleSortChange = useCallback((key: string, direction: 'asc' | 'desc') => {
    setLoading(true);
    setSortKey(key);
    setSortDirection(direction);
    setPage(1);
  }, []);

  const fetchAllReportData = async () => {
    if (!appliedRange) throw new Error('Pilih periode laporan terlebih dahulu.');
    const params = new URLSearchParams();
    params.set('start', appliedRange.start);
    params.set('end', appliedRange.end);
    params.set('all', 'true');
    params.set('search', search);
    params.set('sortBy', sortKey);
    params.set('sortDirection', sortDirection);
    const res = await fetch(`/api/laporan/retur?${params}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Gagal mengambil seluruh data laporan.');
    return json.data as any[];
  };

  const handleExportCSV = async () => {
    setOutputLoading(true);
    try {
      const allData = await fetchAllReportData();
    const headers = ['No. Retur', 'Tanggal & Waktu', 'No. Penjualan', 'Customer', 'Total Item', 'Jumlah Qty', 'Operator', 'Status', 'Alasan Retur'];
      const rows = allData.map(r => [
      getField(r, 'sales_return_number'), getField(r, 'date'), getField(r, 'sales_number'),
      getField(r, 'customer'), getField(r, 'total_items'), getField(r, 'total_quantity'),
      getField(r, 'operator'), getField(r, 'status'), getField(r, 'reason'),
    ]);
      exportToCSV(`Laporan_Retur_${appliedRange?.start || 'semua'}_sd_${appliedRange?.end || 'semua'}`, headers, rows);
    } catch (error) {
      console.error(error);
      setReportError(error instanceof Error ? error.message : 'Gagal mengekspor laporan.');
    } finally {
      setOutputLoading(false);
    }
  };

  const handlePrint = async () => {
    setOutputLoading(true);
    try {
      setPrintData(await fetchAllReportData());
      setPrintRequested(true);
    } catch (error) {
      console.error(error);
      setReportError(error instanceof Error ? error.message : 'Gagal menyiapkan cetak laporan.');
    } finally {
      setOutputLoading(false);
    }
  };

  useEffect(() => {
    if (!printRequested || printData === null) return;
    const frame = window.requestAnimationFrame(() => window.print());
    return () => window.cancelAnimationFrame(frame);
  }, [printData, printRequested]);

  useEffect(() => {
    const afterPrint = () => {
      setPrintData(null);
      setPrintRequested(false);
    };
    window.addEventListener('afterprint', afterPrint);
    return () => window.removeEventListener('afterprint', afterPrint);
  }, []);

  return (
    <>
      <style jsx global>{PRINT_STYLE}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

        {/* Header */}
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Laporan Retur Penjualan</h1>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Laporan &gt; Laporan Retur</span>
          </div>
        </div>

        {/* Filter */}
        <div className="card no-print" style={{ padding: '1.25rem', display: 'flex', gap: '3rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="form-group" style={{ marginBottom: 0, width: "20%" }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Dari Tanggal</label>
            <input type="date" className="form-input" value={start} onChange={e => setStart(e.target.value)} />
          </div>
          <div className="form-group" style={{ marginBottom: 0, width: "20%" }}>
            <label className="form-label" style={{ fontSize: '0.8rem' }}>Sampai Tanggal</label>
            <input type="date" className="form-input" value={end} onChange={e => setEnd(e.target.value)} />
          </div>
          <button className="btn btn-primary" onClick={handleShowReport} disabled={loading || outputLoading || (!start && !end)}>
            {loading ? 'Memuat...' : '🔍 Tampilkan'}
          </button>
          <button className="btn btn-secondary" onClick={handleClearFilters} disabled={outputLoading || (!appliedRange && !start && !end)}>
            Reset
          </button>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-secondary" onClick={handleExportCSV} disabled={!appliedRange || loading || outputLoading} style={{ color: '#16a34a', borderColor: '#16a34a' }}>
              {outputLoading ? 'Menyiapkan...' : '📊 Export CSV'}
            </button>
            <button className="btn btn-primary" onClick={handlePrint} disabled={!appliedRange || loading || outputLoading}>
              🖨️ Cetak / PDF
            </button>
          </div>
        </div>
        {reportError && <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.9rem' }}>{reportError}</div>}

        {/* DataTable view (screen only) */}
        <div className="card report-view" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Data Retur Penjualan</h3>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {loading ? 'Memuat...' : appliedRange ? `${totalCount} retur` : 'Filter tanggal untuk menampilkan data'}
            </span>
          </div>
          {!appliedRange ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
              Pilih tanggal awal dan/atau tanggal akhir, lalu tekan Tampilkan.
            </div>
          ) : loading ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Memuat data...</div>
          ) : (
            <div className="table-container" style={{ border: 'none' }}>
              <ManualDataTable
                data={data}
                columns={[
                  { title: 'No. Retur', value: (row) => getField(row, 'sales_return_number'), className: 'text-center', sortKey: 'sales_return_number', render: (row) => <span style={{ fontWeight: 600 }}>{getField(row, 'sales_return_number') || '-'}</span> },
                  { title: 'Tanggal & Waktu', value: (row) => getField(row, 'date'), className: 'text-center', sortKey: 'date' },
                  { title: 'No. Penjualan', value: (row) => getField(row, 'sales_number'), className: 'text-center', sortKey: 'sales_number' },
                  { title: 'Customer', value: (row) => getField(row, 'customer'), className: 'text-center', sortKey: 'customer' },
                  { title: 'Item Retur', value: (row) => getField(row, 'total_items'), className: 'text-center', render: (row) => Number(getField(row, 'total_items')).toLocaleString('id-ID') },
                  { title: 'Qty Retur', value: (row) => getField(row, 'total_quantity'), className: 'text-center', render: (row) => Number(getField(row, 'total_quantity')).toLocaleString('id-ID') },
                  { title: 'Operator', value: (row) => getField(row, 'operator'), className: 'text-center', sortKey: 'operator' },
                  { title: 'Status', value: (row) => getField(row, 'status'), className: 'text-center', sortKey: 'status', render: (row) => <span className="badge" style={{ background: getField(row, 'status') === 'COMPLETED' ? 'rgba(34,197,94,0.14)' : 'rgba(107,114,128,0.16)', color: getField(row, 'status') === 'COMPLETED' ? '#16a34a' : '#374151' }}>{getField(row, 'status') || '-'}</span> },
                  { title: 'Alasan Retur', value: (row) => getField(row, 'reason'), className: 'text-center', sortKey: 'reason' },
                ]}
                totalCount={totalCount}
                page={page}
                pageSize={pageSize}
                search={search}
                sortKey={sortKey}
                sortDirection={sortDirection}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                onSearchChange={handleSearchChange}
                onSortChange={handleSortChange}
                footer={
                  <tr style={{ background: 'var(--bg-tertiary)', fontWeight: 700 }}>
                    <td colSpan={4} style={{ textAlign: 'right', padding: '1rem' }}>TOTAL HASIL:</td>
                    <td style={{ textAlign: 'right', padding: '1rem' }}>{reportTotals.total_items.toLocaleString('id-ID')}</td>
                    <td style={{ textAlign: 'right', padding: '1rem' }}>{reportTotals.total_quantity.toLocaleString('id-ID')}</td>
                    <td colSpan={3}></td>
                  </tr>
                }
              />
            </div>
          )}
        </div>

        {/* Print-only section */}
        <div className="print-section">
          <div className="print-header">
            <h1>MITRA MOTOR</h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>LAPORAN RETUR PENJUALAN</p>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#555' }}>
              Periode: {appliedRange?.start || 'Semua'} s/d {appliedRange?.end || 'Semua'}
              &nbsp;|&nbsp;
              Dicetak: {printDate}
            </p>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>No</th>
                <th style={{ textAlign: 'center' }}>No. Retur</th>
                <th style={{ textAlign: 'center' }}>Tanggal &amp; Waktu</th>
                <th style={{ textAlign: 'center' }}>No. Penjualan</th>
                <th style={{ textAlign: 'center' }}>Customer</th>
                <th style={{ textAlign: 'center' }}>Item</th>
                <th style={{ textAlign: 'center' }}>Qty</th>
                <th style={{ textAlign: 'center' }}>Operator</th>
                <th style={{ textAlign: 'center' }}>Status</th>
                <th style={{ textAlign: 'center' }}>Alasan</th>
              </tr>
            </thead>
            <tbody>
              {(printData ?? []).map((row, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  <td style={{ fontWeight: 600, textAlign: 'center' }}>{getField(row, 'sales_return_number') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'date') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'sales_number') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'customer') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{Number(getField(row, 'total_items')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center' }}>{Number(getField(row, 'total_quantity')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'operator') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'status') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'reason') || '-'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} style={{ textAlign: 'right' }}>TOTAL RETUR:</td>
                <td style={{ textAlign: 'right' }}>{reportTotals.total_items.toLocaleString('id-ID')}</td>
                <td style={{ textAlign: 'right' }}>{reportTotals.total_quantity.toLocaleString('id-ID')}</td>
                <td colSpan={3}></td>
              </tr>
            </tfoot>
          </table>
          <p style={{ marginTop: '1rem', fontSize: '0.75rem', color: '#555' }}>Total {printData?.length ?? 0} transaksi</p>
        </div>

      </div>
    </>
  );
}
