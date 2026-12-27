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

interface PurchaseReportRow {
  purchase_id: number;
  purchase_number: string;
  date: string;
  supplier: string;
  invoice_no: string;
  total: number;
  user: string;
}

export default function PurchaseReport() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);
  const [data, setData] = useState<PurchaseReportRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [outputLoading, setOutputLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [printData, setPrintData] = useState<PurchaseReportRow[] | null>(null);
  const [printRequested, setPrintRequested] = useState(false);
  const [printDate, setPrintDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Selected Purchase Detail State
  const [selectedPurchaseDetail, setSelectedPurchaseDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setPrintDate(
      new Date().toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
      })
    );
  }, []);

  const getField = (item: any, key: string) => {
    switch (key) {
      case 'purchase_id': return item.purchase_id || item.purchaseId || '';
      case 'purchase_number': return item.purchase_number || item.purchaseNumber || '';
      case 'date': return item.date || item.purchase_datetime || '';
      case 'supplier': return item.supplier || item.supplier_name || item.supplier_name_snapshot || '';
      case 'invoice_no': return item.invoice_no || item.supplier_invoice_number || '';
      case 'total': return Number(item.total || item.total_amount || 0);
      case 'user': return item.user || item.created_by_name || item.created_by_name_snapshot || '';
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
      const res = await fetch(`/api/laporan/purchase?${params}`, { signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memuat laporan pembelian.');
      setData(json.data);
      setTotalCount(json.totalCount);
      setTotalAmount(json.totals.total);
      setReportError('');
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setData([]);
      setTotalCount(0);
      setTotalAmount(0);
      setLoading(false);
      setPrintData(null);
      setPrintRequested(false);
      setReportError(error instanceof Error ? error.message : 'Gagal memuat laporan pembelian.');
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
    setTotalAmount(0);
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
    const res = await fetch(`/api/laporan/purchase?${params}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Gagal mengambil seluruh data laporan.');
    return json.data as PurchaseReportRow[];
  };

  const handleExportCSV = async () => {
    setOutputLoading(true);
    try {
      const allData = await fetchAllReportData();
      const headers = ['No. Pembelian', 'Tanggal & Waktu', 'Supplier', 'No. Faktur Supplier', 'Total (Rp)', 'Pembuat'];
      const rows = allData.map(r => [
        getField(r, 'purchase_number'), getField(r, 'date'), getField(r, 'supplier'),
        getField(r, 'invoice_no'), getField(r, 'total'), getField(r, 'user'),
      ]);
      exportToCSV(`Laporan_Pembelian_${appliedRange?.start || 'semua'}_sd_${appliedRange?.end || 'semua'}`, headers, rows);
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

  const handleSelectPurchase = async (row: any) => {
    setDetailLoading(true);
    setSelectedPurchaseDetail(null);
    try {
      let purchaseObj = null;
      if (row._purchase_id || row.purchase_id) {
        const pId = row._purchase_id || row.purchase_id;
        const res = await fetch(`/api/purchase/${pId}`);
        if (res.ok) purchaseObj = await res.json();
      }

      if (purchaseObj) {
        setSelectedPurchaseDetail(purchaseObj);
      } else {
        setSelectedPurchaseDetail(row);
      }
    } catch (e) {
      console.error('Error fetching purchase detail:', e);
      setSelectedPurchaseDetail(row);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <>
      <style jsx global>{PRINT_STYLE}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

        {/* Header */}
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Laporan Pembelian</h1>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Laporan &gt; Laporan Pembelian</span>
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
          <button className="btn btn-primary" onClick={handleShowReport} disabled={loading || outputLoading || (!start && !end)} >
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

        {/* Detail Transaksi Pembelian View (If selected) */}
        {detailLoading && (
          <div className="card no-print" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Memuat detail transaksi pembelian...
          </div>
        )}

        {selectedPurchaseDetail && !detailLoading && (
          <div className="card no-print" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', border: '2px solid var(--primary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--primary)', margin: 0, fontWeight: 700 }}>
                Rincian Transaksi Pembelian: {selectedPurchaseDetail.purchase_number}
              </h3>
              <button
                className="btn btn-secondary"
                onClick={() => setSelectedPurchaseDetail(null)}
                style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
              >
                ✖ Tutup Detail
              </button>
            </div>

            {/* Info Summary Grid */}
            <div style={{ background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '0.75rem', fontSize: '0.9rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}>Nomor Pembelian</div>
                <div style={{ fontWeight: 600 }}>: {selectedPurchaseDetail.purchase_number}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Tanggal &amp; Waktu</div>
                <div style={{ fontWeight: 500 }}>: {selectedPurchaseDetail.purchase_datetime ? new Date(selectedPurchaseDetail.purchase_datetime).toLocaleString('id-ID') : '-'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Supplier</div>
                <div style={{ fontWeight: 500 }}>: {selectedPurchaseDetail.supplier_name_snapshot || selectedPurchaseDetail.supplier?.supplier_name || '-'}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '0.75rem', fontSize: '0.9rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}>No. Faktur Supplier</div>
                <div style={{ fontWeight: 500 }}>: {selectedPurchaseDetail.supplier_invoice_number || '-'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Total Pembelian</div>
                <div style={{ fontWeight: 600, color: 'var(--primary)' }}>: Rp {Number(selectedPurchaseDetail.total_amount || 0).toLocaleString('id-ID')}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Pembuat / Operator</div>
                <div style={{ fontWeight: 500 }}>: {selectedPurchaseDetail.created_by_name_snapshot || selectedPurchaseDetail.creator?.full_name || '-'}</div>
              </div>
            </div>

            {/* Product Details Table */}
            <div>
              <h4 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.75rem', fontWeight: 600 }}>
                Detail Produk Pembelian
              </h4>
              <div className="table-container" style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflowX: 'auto' }}>
                <table className="table" style={{ width: '100%', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-tertiary)' }}>
                      <th style={{ width: '40px', textAlign: 'center' }}>No</th>
                      <th style={{ textAlign: 'center' }}>Kode Produk</th>
                      <th>Nama Produk</th>
                      <th style={{ textAlign: 'center' }}>Satuan</th>
                      <th style={{ textAlign: 'right' }}>Qty</th>
                      <th style={{ textAlign: 'right' }}>Harga Beli</th>
                      <th style={{ textAlign: 'right' }}>Total Produk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedPurchaseDetail.details || []).map((det: any, idx: number) => {
                      const qty = det.quantity || 0;
                      const price = Number(det.purchase_unit_price || det.unit_price || 0);
                      const lineTotal = Number(det.line_total || qty * price);
                      return (
                        <tr key={idx}>
                          <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{det.product_code_snapshot || det.product?.product_code || '-'}</td>
                          <td style={{ fontWeight: 600 }}>{det.product_name_snapshot || det.product?.product_name || '-'}</td>
                          <td style={{ textAlign: 'center' }}>{det.unit_name_snapshot || det.product?.unit?.unit_name || 'PCS'}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{qty}</td>
                          <td style={{ textAlign: 'right' }}>Rp {price.toLocaleString('id-ID')}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>Rp {lineTotal.toLocaleString('id-ID')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DataTable view (screen only) */}
        <div className="card report-view" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Data Transaksi Pembelian</h3>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {loading ? 'Memuat...' : appliedRange ? `${totalCount} transaksi` : 'Filter tanggal untuk menampilkan data'}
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
                  { title: 'No. Pembelian', value: (row) => getField(row, 'purchase_number'), className: 'text-center', sortKey: 'purchase_number', render: (row) => <span style={{ fontWeight: 600 }}>{getField(row, 'purchase_number') || '-'}</span> },
                  { title: 'Tanggal & Waktu', value: (row) => getField(row, 'date'), className: 'text-center', sortKey: 'date' },
                  { title: 'Supplier', value: (row) => getField(row, 'supplier'), className: 'text-center', sortKey: 'supplier' },
                  { title: 'No. Faktur Supplier', value: (row) => getField(row, 'invoice_no'), className: 'text-center', sortKey: 'invoice_no' },
                  { title: 'Total (Rp)', value: (row) => getField(row, 'total'), className: 'text-center', sortKey: 'total', render: (row) => <span style={{ fontWeight: 600 }}>{Number(getField(row, 'total')).toLocaleString('id-ID')}</span> },
                  { title: 'Pembuat', value: (row) => getField(row, 'user'), className: 'text-center', sortKey: 'user' },
                  {
                    title: 'Aksi',
                    value: () => '',
                    className: 'text-center',
                    render: (row) => (
                      <button
                        className="btn btn-primary"
                        style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => handleSelectPurchase(row)}
                      >
                        Pilih
                      </button>
                    ),
                  },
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
                    <td colSpan={4} style={{ textAlign: 'right', padding: '1rem' }}>TOTAL PEMBELIAN:</td>
                    <td style={{ textAlign: 'right', padding: '1rem', color: 'var(--primary)', fontSize: '1.05rem' }}>
                      Rp {totalAmount.toLocaleString('id-ID')}
                    </td>
                    <td></td>
                    <td></td>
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
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>LAPORAN TRANSAKSI PEMBELIAN</p>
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
                <th style={{ textAlign: 'center' }}>No. Pembelian</th>
                <th style={{ textAlign: 'center' }}>Tanggal &amp; Waktu</th>
                <th style={{ textAlign: 'center' }}>Supplier</th>
                <th style={{ textAlign: 'center' }}>No. Faktur Supplier</th>
                <th style={{ textAlign: 'center' }}>Total (Rp)</th>
                <th style={{ textAlign: 'center' }}>Pembuat</th>
              </tr>
            </thead>
            <tbody>
              {(printData ?? []).map((row, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{getField(row, 'purchase_number') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'date') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'supplier') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'invoice_no') || '-'}</td>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{Number(getField(row, 'total')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'user') || '-'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} style={{ textAlign: 'right' }}>TOTAL PEMBELIAN:</td>
                <td style={{ textAlign: 'right' }}>Rp {totalAmount.toLocaleString('id-ID')}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
          <p style={{ marginTop: '1rem', fontSize: '0.75rem', color: '#555' }}>Total {printData?.length ?? 0} transaksi</p>
        </div>

      </div>
    </>
  );
}
