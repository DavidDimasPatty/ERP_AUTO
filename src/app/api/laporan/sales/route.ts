import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { format } from "date-fns";

const sortFields = {
  sales_number: 'sales_number',
  date: 'sales_datetime',
  type: 'sales_type',
  customer: 'customer_name_snapshot',
  cashier: 'cashier_name_snapshot',
  subtotal: 'subtotal',
  discount: 'discount_amount',
  total: 'total_amount',
  status: 'payment_status',
} as const;

function isValidDate(value: string | null) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function getSearchDateRange(value: string): { gte: Date; lte: Date } | null {
  const isoDate = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const localDate = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(value);
  const year = Number(isoDate?.[1] ?? localDate?.[3]);
  const month = Number(isoDate?.[2] ?? localDate?.[2]);
  const day = Number(isoDate?.[3] ?? localDate?.[1]);
  if (!year || !month || !day) return null;

  const gte = new Date(Date.UTC(year, month - 1, day));
  if (gte.getUTCFullYear() !== year || gte.getUTCMonth() !== month - 1 || gte.getUTCDate() !== day) return null;
  return { gte, lte: new Date(gte.getTime() + 86_400_000 - 1) };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const start = searchParams.get('start');
    const end = searchParams.get('end');
    const isPaginated = searchParams.has('page') || searchParams.has('pageSize');
    const getAll = searchParams.get('all') === 'true';

    if (!isValidDate(start) || !isValidDate(end)) {
      return NextResponse.json({ message: 'Format tanggal tidak valid.' }, { status: 400 });
    }

    if (start && end && start > end) {
      return NextResponse.json({ message: 'Tanggal awal tidak boleh melewati tanggal akhir.' }, { status: 400 });
    }

    if ((isPaginated || getAll) && !start && !end) {
      return NextResponse.json({ message: 'Isi minimal satu tanggal untuk melihat laporan.' }, { status: 400 });
    }

    let where: Prisma.t_salesWhereInput = {};

    if (start || end) {
      where.sales_datetime = {};
      if (start) {
        where.sales_datetime.gte = new Date(`${start}T00:00:00.000Z`);
      }
      if (end) {
        where.sales_datetime.lte = new Date(`${end}T23:59:59.999Z`);
      }
    }

    const search = searchParams.get('search')?.trim();
    if (search) {
      const searchConditions: Prisma.t_salesWhereInput[] = [
        { sales_number: { contains: search } },
        { sales_type: { contains: search } },
        { customer_name_snapshot: { contains: search } },
        { cashier_name_snapshot: { contains: search } },
        { payment_status: { contains: search } },
        { transaction_status: { contains: search } },
      ];
      const numericSearch = Number(search);
      if (Number.isFinite(numericSearch)) {
        searchConditions.push(
          { subtotal: numericSearch },
          { discount_amount: numericSearch },
          { total_amount: numericSearch },
        );
      }
      const dateRange = getSearchDateRange(search);
      if (dateRange) searchConditions.push({ sales_datetime: dateRange });
      where = { AND: [where, { OR: searchConditions }] };
    }

    const requestedSort = searchParams.get('sortBy') ?? 'date';
    const sortField = Object.entries(sortFields).find(([key]) => key === requestedSort)?.[1] ?? 'sales_datetime';
    const sortDirection = searchParams.get('sortDirection') === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.t_salesOrderByWithRelationInput[] = [
      { [sortField]: sortDirection },
      { sales_id: 'desc' },
    ];

    const requestedPage = Number(searchParams.get('page') ?? 1);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const requestedPageSize = Number(searchParams.get('pageSize') ?? 10);
    const pageSize = [10, 25, 50, 100].includes(requestedPageSize) ? requestedPageSize : 10;

    const sales = await prisma.t_sales.findMany({
      where,
      orderBy,
      ...(isPaginated && !getAll ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      include: {
        customer: true,
        cashier: {
          select: {
            full_name: true,
            username: true,
          },
        },
      },
    });

    const data = sales.map((s) => ({
      sales_id: s.sales_id,
      sales_number: s.sales_number,
      date: s.sales_datetime
        ? format(new Date(s.sales_datetime), "d-M-yyyy HH:mm:ss")
        : "-",
      type: s.sales_type || 'BENGKEL',
      customer: s.customer_name_snapshot || s.customer?.customer_name || 'Pelanggan Umum',
      cashier: s.cashier_name_snapshot || s.cashier?.full_name || '-',
      subtotal: Number(s.subtotal) || 0,
      discount: Number(s.discount_amount) || 0,
      total: Number(s.total_amount) || 0,
      status: s.payment_status || 'PAID',
    }));

    if (isPaginated || getAll) {
      const [totalCount, totals] = await prisma.$transaction([
        prisma.t_sales.count({ where }),
        prisma.t_sales.aggregate({
          where,
          _sum: { subtotal: true, discount_amount: true, total_amount: true },
        }),
      ]);

      return NextResponse.json({
        data,
        totalCount,
        page,
        pageSize,
        totals: {
          subtotal: Number(totals._sum.subtotal) || 0,
          discount: Number(totals._sum.discount_amount) || 0,
          total: Number(totals._sum.total_amount) || 0,
        },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET Laporan Sales Error:', error);
    return NextResponse.json({ message: 'Kesalahan server internal' }, { status: 500 });
  }
}
