"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { exportToCSV } from '@/lib/exportExcel';
import ManualDataTable from '@/components/ManualDataTable';
import * as ThermalPrint from '@/lib/thermalPrint';
import Swal from 'sweetalert2';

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

interface SalesReportRow {
  sales_id: number;
  sales_number: string;
  date: string;
  type: string;
  customer: string;
  cashier: string;
  subtotal: number;
  discount: number;
  total: number;
  status: string;
}

export default function SalesReport() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [appliedRange, setAppliedRange] = useState<{ start: string; end: string } | null>(null);
  const [data, setData] = useState<SalesReportRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [reportTotals, setReportTotals] = useState({ subtotal: 0, discount: 0, total: 0 });
  const [loading, setLoading] = useState(false);
  const [outputLoading, setOutputLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportPrintData, setReportPrintData] = useState<SalesReportRow[] | null>(null);
  const [reportPrintRequested, setReportPrintRequested] = useState(false);
  const [printDate, setPrintDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Selected Transaction Detail State
  const [selectedSaleDetail, setSelectedSaleDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Printer & Reprint State
  const [qzStatus, setQzStatus] = useState<'idle' | 'printing' | 'done' | 'error'>('idle');
  const [printReceiptData, setPrintReceiptData] = useState<any | null>(null);
  const [isPrintReceiptReady, setIsPrintReceiptReady] = useState(false);

  const getField = (item: any, key: string) => {
    switch (key) {
      case 'sales_number': return item.sales_number || item.salesNumber || '';
      case 'date': return item.date || item.sales_datetime || '';
      case 'type': return item.type || item.sales_type || '';
      case 'customer': return item.customer || item.customer_name || item.customer_name_snapshot || '';
      case 'cashier': return item.cashier || item.cashier_name || item.cashier_name_snapshot || '';
      case 'subtotal': return Number(item.subtotal || item.subtotal_amount || item.total_amount || 0);
      case 'discount': return Number(item.discount || item.discount_amount || 0);
      case 'total': return Number(item.total || item.total_amount || 0);
      case 'status': return item.status || item.payment_status || item.transaction_status || '';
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
      const res = await fetch(`/api/laporan/sales?${params}`, { signal });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memuat laporan penjualan.');
      setData(json.data);
      setTotalCount(json.totalCount);
      setReportTotals(json.totals);
      setReportError('');
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setData([]);
      setTotalCount(0);
      setReportTotals({ subtotal: 0, discount: 0, total: 0 });
      setReportError(error instanceof Error ? error.message : 'Gagal memuat laporan penjualan.');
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
    setReportTotals({ subtotal: 0, discount: 0, total: 0 });
    setReportPrintData(null);
    setReportPrintRequested(false);
    setLoading(false);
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
    const res = await fetch(`/api/laporan/sales?${params}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.message || 'Gagal mengambil seluruh data laporan.');
    return json.data as SalesReportRow[];
  };

  const handleExportCSV = async () => {
    setOutputLoading(true);
    try {
      const allData = await fetchAllReportData();
      const headers = ['No. Penjualan', 'Tanggal & Waktu', 'Jenis', 'Customer', 'Kasir', 'Subtotal (Rp)', 'Diskon (Rp)', 'Total (Rp)', 'Status'];
      const rows = allData.map(r => [
        getField(r, 'sales_number'), getField(r, 'date'), getField(r, 'type'),
        getField(r, 'customer'), getField(r, 'cashier'),
        getField(r, 'subtotal'), getField(r, 'discount'), getField(r, 'total'), getField(r, 'status'),
      ]);
      exportToCSV(`Laporan_Penjualan_${appliedRange?.start || 'semua'}_sd_${appliedRange?.end || 'semua'}`, headers, rows);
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
      setReportPrintData(await fetchAllReportData());
      setReportPrintRequested(true);
    } catch (error) {
      console.error(error);
      setReportError(error instanceof Error ? error.message : 'Gagal menyiapkan cetak laporan.');
    } finally {
      setOutputLoading(false);
    }
  };

  const handleSelectSale = async (row: any) => {
    setDetailLoading(true);
    setSelectedSaleDetail(null);
    try {
      let salesObj = null;
      if (row.sales_id) {
        const res = await fetch(`/api/sales/${row.sales_id}`);
        if (res.ok) salesObj = await res.json();
      }
      
      if (!salesObj && row._sales_number) {
        const res = await fetch(`/api/returns/check-sales/${encodeURIComponent(row._sales_number)}`);
        if (res.ok) salesObj = await res.json();
      }

      if (salesObj) {
        setSelectedSaleDetail(salesObj);
      } else {
        // Fallback to row data
        setSelectedSaleDetail(row);
      }
    } catch (e) {
      console.error('Error fetching sales detail:', e);
      setSelectedSaleDetail(row);
    } finally {
      setDetailLoading(false);
    }
  };

  // Print Receipt handler
  const handlePrintReceipt = async (sale: any) => {
    if (!sale) return;
    setQzStatus('printing');
    try {
      // Panggil server-side printing
      await ThermalPrint.printReceipt(sale);
      setQzStatus('done');
      Swal.fire({
        icon: 'success',
        title: 'Cetak Struk Berhasil',
        text: 'Permintaan cetak struk telah dikirim ke printer.',
        timer: 2000,
        showConfirmButton: false,
      });
      // Reset status setelah 3 detik
      setTimeout(() => setQzStatus('idle'), 3000);
    } catch (err) {
      console.warn('[Thermal Print] Gagal, fallback ke window.print():', err);
      setQzStatus('error');
      
      // Persiapkan data cetak browser
      setPrintReceiptData(sale);
      setIsPrintReceiptReady(true);
      
      // Tambahkan style override print khusus struk
      const styleId = 'receipt-print-override-style';
      let styleEl = document.getElementById(styleId);
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        styleEl.innerHTML = `
          @media print {
            @page {
              size: 75mm auto !important;
              margin: 0 !important;
            }
            html, body {
              display: block !important;
              width: 75mm !important;
              height: auto !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #fff !important;
              color: #000 !important;
            }
            body * {
              visibility: hidden !important;
            }
            .no-print, .print-section, .report-view, .sales-main-content, aside, header, nav, .card {
              display: none !important;
            }
            #receipt-reprint-area, #receipt-reprint-area * {
              visibility: visible !important;
            }
            #receipt-reprint-area {
              display: block !important;
              position: fixed !important;
              left: 0 !important;
              top: 0 !important;
              width: 75mm !important;
              max-width: 75mm !important;
              box-sizing: border-box !important;
              margin: 0 !important;
              padding: 4mm 3mm !important;
              overflow: visible !important;
              background: #fff !important;
              color: #000 !important;
              font-family: sans-serif;
              font-size: 10pt !important;
              line-height: 1.25 !important;
            }
            #receipt-reprint-area table {
              width: 100% !important;
              border-collapse: collapse !important;
              margin: 7px 0 !important;
              table-layout: fixed !important;
            }
            #receipt-reprint-area th, #receipt-reprint-area td {
              border: 1px solid #000 !important;
              padding: 4px 5px !important;
              font-size: 9pt !important;
              vertical-align: middle !important;
              word-break: break-word !important;
              overflow-wrap: break-word !important;
            }
            #receipt-reprint-area th:first-child, #receipt-reprint-area td:first-child {
              width: 44% !important;
              text-align: left !important;
            }
            #receipt-reprint-area th:nth-child(2), #receipt-reprint-area td:nth-child(2) {
              width: 12% !important;
              text-align: center !important;
            }
            #receipt-reprint-area th:nth-child(3), #receipt-reprint-area td:nth-child(3) {
              width: 22% !important;
              text-align: right !important;
            }
            #receipt-reprint-area th:nth-child(4), #receipt-reprint-area td:nth-child(4) {
              width: 22% !important;
              text-align: right !important;
            }
            #receipt-reprint-area hr {
              border: 0 !important;
              border-top: 1px dashed #000 !important;
              margin: 5px 0 !important;
            }
          }
        `;
        document.head.appendChild(styleEl);
      }

      // Trigger print dialog
      setTimeout(() => {
        window.print();
      }, 500);
    }
  };

  useEffect(() => {
    if (!reportPrintRequested || reportPrintData === null) return;
    const frame = window.requestAnimationFrame(() => window.print());
    return () => window.cancelAnimationFrame(frame);
  }, [reportPrintData, reportPrintRequested]);

  useEffect(() => {
    const afterPrint = () => {
      setIsPrintReceiptReady(false);
      setPrintReceiptData(null);
      setReportPrintData(null);
      setReportPrintRequested(false);
      setQzStatus('idle');
      
      // Clean up the dynamic receipt style override if it exists
      const styleEl = document.getElementById('receipt-print-override-style');
      if (styleEl) {
        styleEl.remove();
      }
    };
    window.addEventListener('afterprint', afterPrint);
    return () => window.removeEventListener('afterprint', afterPrint);
  }, []);

  useEffect(() => {
    setPrintDate(
      new Date().toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
      })
    );
  }, []);

  return (
    <>
      <style jsx global>{PRINT_STYLE}</style>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

        {/* Header */}
        <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Laporan Penjualan</h1>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Laporan &gt; Laporan Penjualan</span>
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

        {/* Detail Transaksi View (If selected) */}
        {detailLoading && (
          <div className="card no-print" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            Memuat detail transaksi...
          </div>
        )}

        {selectedSaleDetail && !detailLoading && (
          <div className="card no-print" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', border: '2px solid var(--primary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', color: 'var(--primary)', margin: 0, fontWeight: 700 }}>
                Rincian Transaksi: {selectedSaleDetail.sales_number}
              </h3>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  className="btn btn-primary"
                  onClick={() => handlePrintReceipt(selectedSaleDetail)}
                  disabled={qzStatus === 'printing'}
                  style={{
                    padding: '0.4rem 0.8rem',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    background: qzStatus === 'done' ? '#10b981' : qzStatus === 'error' ? '#ef4444' : 'var(--primary)',
                    borderColor: qzStatus === 'done' ? '#10b981' : qzStatus === 'error' ? '#ef4444' : 'var(--primary)'
                  }}
                >
                  {qzStatus === 'printing' ? '⏳ Mencetak...' : qzStatus === 'done' ? '✅ Struk Tercetak' : qzStatus === 'error' ? '🖨️ Cetak Ulang (Browser)' : '🖨️ Cetak Struk'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setSelectedSaleDetail(null)}
                  style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                >
                  ✖ Tutup Detail
                </button>
              </div>
            </div>

            {/* Info Summary Grid */}
            <div style={{ background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-md)', padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '0.75rem', fontSize: '0.9rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}>Nomor Transaksi</div>
                <div style={{ fontWeight: 600 }}>: {selectedSaleDetail.sales_number}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Tanggal Transaksi</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.sales_datetime ? new Date(selectedSaleDetail.sales_datetime).toLocaleString('id-ID') : '-'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Jenis Penjualan</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.sales_type || 'BENGKEL'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Customer</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.customer_name_snapshot || selectedSaleDetail.customer?.customer_name || 'Pelanggan Umum'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Kasir</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.cashier_name_snapshot || selectedSaleDetail.cashier?.full_name || '-'}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '0.75rem', fontSize: '0.9rem' }}>
                <div style={{ color: 'var(--text-secondary)' }}>Subtotal</div>
                <div style={{ fontWeight: 500 }}>: Rp {Number(selectedSaleDetail.subtotal || 0).toLocaleString('id-ID')}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Diskon</div>
                <div style={{ fontWeight: 500 }}>: Rp {Number(selectedSaleDetail.discount_amount || 0).toLocaleString('id-ID')}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Total</div>
                <div style={{ fontWeight: 600, color: 'var(--primary)' }}>: Rp {Number(selectedSaleDetail.total_amount || 0).toLocaleString('id-ID')}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Status Pembayaran</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.payment_status || 'PAID'}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Status Transaksi</div>
                <div style={{ fontWeight: 500 }}>: {selectedSaleDetail.transaction_status || 'COMPLETED'}</div>
              </div>
            </div>

            {/* Product Details Table */}
            <div>
              <h4 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '0.75rem', fontWeight: 600 }}>
                Detail Produk yang Dibeli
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
                      <th style={{ textAlign: 'right' }}>Harga Jual</th>
                      <th style={{ textAlign: 'right' }}>Total Produk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedSaleDetail.details || []).map((det: any, idx: number) => {
                      const qty = det.quantity || det.sold_quantity || 0;
                      const price = Number(det.unit_price || 0);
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
            <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Data Transaksi Penjualan</h3>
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
                  { title: 'No. Penjualan', value: (row) => getField(row, 'sales_number'), className: 'text-center', sortKey: 'sales_number' },
                  { title: 'Tanggal & Waktu', value: (row) => getField(row, 'date'), className: 'text-center', sortKey: 'date' },
                  { title: 'Jenis', value: (row) => getField(row, 'type'), className: 'text-center', sortKey: 'type', render: (row) => <span className="badge" style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--primary)' }}>{getField(row, 'type') || 'BENGKEL'}</span> },
                  { title: 'Customer', value: (row) => getField(row, 'customer'), className: 'text-center', sortKey: 'customer' },
                  { title: 'Kasir', value: (row) => getField(row, 'cashier'), className: 'text-center', sortKey: 'cashier' },
                  { title: 'Subtotal (Rp)', value: (row) => getField(row, 'subtotal'), className: 'text-center', sortKey: 'subtotal', render: (row) => Number(getField(row, 'subtotal')).toLocaleString('id-ID') },
                  { title: 'Diskon (Rp)', value: (row) => getField(row, 'discount'), className: 'text-center', sortKey: 'discount', render: (row) => Number(getField(row, 'discount')).toLocaleString('id-ID') },
                  { title: 'Total (Rp)', value: (row) => getField(row, 'total'), className: 'text-center', sortKey: 'total', render: (row) => <span style={{ fontWeight: 600 }}>{Number(getField(row, 'total')).toLocaleString('id-ID')}</span> },
                  { title: 'Status', value: (row) => getField(row, 'status'), className: 'text-center', sortKey: 'status', render: (row) => <span className="badge badge-success">{getField(row, 'status') || 'PAID'}</span> },
                  {
                    title: 'Aksi',
                    value: () => '',
                    className: 'text-center',
                    render: (row) => (
                      <button
                        className="btn btn-primary"
                        style={{ padding: '0.4rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => handleSelectSale(row)}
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
                    <td colSpan={5} style={{ textAlign: 'right', padding: '1rem' }}>TOTAL HASIL:</td>
                    <td style={{ textAlign: 'right', padding: '1rem' }}>Rp {reportTotals.subtotal.toLocaleString('id-ID')}</td>
                    <td style={{ textAlign: 'right', padding: '1rem' }}>Rp {reportTotals.discount.toLocaleString('id-ID')}</td>
                    <td style={{ textAlign: 'right', padding: '1rem', color: 'var(--primary)', fontSize: '1.05rem' }}>Rp {reportTotals.total.toLocaleString('id-ID')}</td>
                    <td></td>
                    <td></td>
                  </tr>
                }
              />
            </div>
          )}
        </div>

        {/* Print-only section — plain table, no pagination */}
        <div className="print-section">
          <div className="print-header">
            <h1>MITRA MOTOR</h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>LAPORAN TRANSAKSI PENJUALAN</p>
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
                <th style={{ textAlign: 'center' }}>No. Penjualan</th>
                <th style={{ textAlign: 'center' }}>Tanggal &amp; Waktu</th>
                <th style={{ textAlign: 'center' }}>Jenis</th>
                <th style={{ textAlign: 'center' }}>Customer</th>
                <th style={{ textAlign: 'center' }}>Kasir</th>
                <th style={{ textAlign: 'center' }}>Subtotal (Rp)</th>
                <th style={{ textAlign: 'center' }}>Diskon (Rp)</th>
                <th style={{ textAlign: 'center' }}>Total (Rp)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(reportPrintData ?? []).map((row, idx) => (
                <tr key={idx}>
                  <td>{idx + 1}</td>
                  <td style={{ fontWeight: 600, textAlign: 'center' }}>{getField(row, 'sales_number') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'date') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'type') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'customer') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'cashier') || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{Number(getField(row, 'subtotal')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center' }}>{Number(getField(row, 'discount')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{Number(getField(row, 'total')).toLocaleString('id-ID')}</td>
                  <td style={{ textAlign: 'center' }}>{getField(row, 'status') || '-'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={6} style={{ textAlign: 'right' }}>TOTAL PENJUALAN:</td>
                <td style={{ textAlign: 'center' }}>Rp {reportTotals.subtotal.toLocaleString('id-ID')}</td>
                <td style={{ textAlign: 'center' }}>Rp {reportTotals.discount.toLocaleString('id-ID')}</td>
                <td style={{ textAlign: 'center' }}>Rp {reportTotals.total.toLocaleString('id-ID')}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
          <p style={{ marginTop: '1rem', fontSize: '0.75rem', color: '#555' }}>
            Total {reportPrintData?.length ?? 0} transaksi
          </p>
        </div>

        {/* Reprint receipt area for browser print fallback */}
        {printReceiptData && (
          <div
            id="receipt-reprint-area"
            style={{
              display: isPrintReceiptReady ? 'block' : 'none',
              position: 'absolute',
              left: '-9999px',
              top: '40px',
              width: '75mm',
              overflow: 'hidden'
            }}
          >
            <div style={{ width: '100%', padding: '1rem', background: '#fff', color: '#000', marginTop: '30px' }}>
              <h2 style={{ margin: '0 0 0.5rem', textAlign: 'left', fontSize: '16pt', fontWeight: 'bold' }}>MITRA MOTOR </h2>
              <p style={{ margin: '0 0 0.5rem', fontSize: '10pt' }}>Alamat : PONDOK UNGGU PERMAI NO. 7C, KOTA BEKASI, JAWA BARAT, INDONESIA</p>
              <p style={{ margin: '0 0 0.5rem', fontSize: '10pt' }}>No.HP : +(62)813-1026-5040</p>
              <hr style={{ border: '0', borderTop: '1px dashed #000', margin: '5px 0' }} />
              <hr style={{ border: '0', borderTop: '1px dashed #000', margin: '5px 0' }} />
              <p style={{ margin: '0.25rem 0', marginTop: '25px', fontSize: '10pt' }}>No. Transaksi: <strong>{printReceiptData.sales_number}</strong></p>
              <p style={{ margin: '0.25rem 0', fontSize: '10pt' }}>Tanggal: <strong>{printReceiptData.sales_datetime ? new Date(printReceiptData.sales_datetime).toLocaleString('id-ID') : '-'}</strong></p>
              <p style={{ margin: '0.25rem 0', fontSize: '10pt' }}>Kasir: <strong>{printReceiptData.cashier_name_snapshot || printReceiptData.cashier?.full_name || '-'}</strong></p>
              <p style={{ margin: '0.25rem 0', fontSize: '10pt' }}>Customer: <strong>{printReceiptData.customer_name_snapshot || printReceiptData.customer?.customer_name || 'Pelanggan Umum'}</strong></p>

              <table style={{ width: '100%', margin: '7px 0', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>Produk</th>
                    <th style={{ textAlign: 'center', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>Qty</th>
                    <th style={{ textAlign: 'right', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>Harga</th>
                    <th style={{ textAlign: 'right', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(printReceiptData.details || []).map((item: any, index: number) => {
                    const qty = item.quantity || item.sold_quantity || 0;
                    const price = Number(item.unit_price || 0);
                    const lineTotal = Number(item.line_total || qty * price);
                    return (
                      <tr key={index}>
                        <td style={{ border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>{item.product_name_snapshot || item.product?.product_name || '-'}</td>
                        <td style={{ textAlign: 'center', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>{qty}</td>
                        <td style={{ textAlign: 'right', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>{price.toLocaleString('id-ID')}</td>
                        <td style={{ textAlign: 'right', border: '1px solid #000', padding: '4px 5px', fontSize: '9pt' }}>{lineTotal.toLocaleString('id-ID')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div style={{ marginTop: '1rem', display: 'grid', gap: '0.5rem', fontSize: '10pt' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal</span>
                  <strong>Rp {Number(printReceiptData.subtotal || 0).toLocaleString('id-ID')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Diskon</span>
                  <strong>Rp {Number(printReceiptData.discount_amount || 0).toLocaleString('id-ID')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total</span>
                  <strong>Rp {Number(printReceiptData.total_amount || 0).toLocaleString('id-ID')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Bayar ({printReceiptData.payments?.[0]?.payment_method || '-'})</span>
                  <strong>Rp {Number(printReceiptData.payments?.[0]?.tendered_amount || printReceiptData.total_amount).toLocaleString('id-ID')}</strong>
                </div>
                {printReceiptData.payments?.[0] && printReceiptData.payments[0].change_amount !== undefined && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Kembalian</span>
                    <strong>Rp {Number(printReceiptData.payments[0].change_amount).toLocaleString('id-ID')}</strong>
                  </div>
                )}
              </div>
              <hr style={{ border: '0', borderTop: '1px dashed #000', margin: '5px 0' }} />
              <hr style={{ border: '0', borderTop: '1px dashed #000', margin: '5px 0' }} />
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', fontSize: '9pt' }}>
                <strong style={{ textAlign: 'center' }}>Terima kasih sudah berbelanja di Mitra Motor</strong>
              </div>
            </div>
          </div>
        )}

      </div>
    </>
  );
}
