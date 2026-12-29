import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { format } from 'date-fns';

const sortFields = {
  sales_return_number: 'sales_return_number',
  date: 'return_datetime',
  sales_number: 'sales_number_snapshot',
  customer: 'customer_name_snapshot',
  operator: 'created_by_name_snapshot',
  status: 'return_status',
  reason: 'return_reason',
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

    let where: Prisma.t_sales_returnWhereInput = {};

    if (start || end) {
      where.return_datetime = {};
      if (start) {
        where.return_datetime.gte = new Date(`${start}T00:00:00.000Z`);
      }
      if (end) {
        where.return_datetime.lte = new Date(`${end}T23:59:59.999Z`);
      }
    }

    const search = searchParams.get('search')?.trim();
    if (search) {
      const searchConditions: Prisma.t_sales_returnWhereInput[] = [
        { sales_return_number: { contains: search } },
        { sales_number_snapshot: { contains: search } },
        { customer_name_snapshot: { contains: search } },
        { created_by_name_snapshot: { contains: search } },
        { return_status: { contains: search } },
        { return_reason: { contains: search } },
      ];
      const dateRange = getSearchDateRange(search);
      if (dateRange) searchConditions.push({ return_datetime: dateRange });
      where = { AND: [where, { OR: searchConditions }] };
    }

    const requestedSort = searchParams.get('sortBy') ?? 'date';
    const sortField = Object.entries(sortFields).find(([key]) => key === requestedSort)?.[1] ?? 'return_datetime';
    const sortDirection = searchParams.get('sortDirection') === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.t_sales_returnOrderByWithRelationInput[] = [
      { [sortField]: sortDirection },
      { sales_return_id: 'desc' },
    ];

    const requestedPage = Number(searchParams.get('page') ?? 1);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const requestedPageSize = Number(searchParams.get('pageSize') ?? 10);
    const pageSize = [10, 25, 50, 100].includes(requestedPageSize) ? requestedPageSize : 10;

    const retur = await prisma.t_sales_return.findMany({
      where,
      orderBy,
      ...(isPaginated && !getAll ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      include: {
        creator: {
          select: {
            full_name: true,
            username: true,
          },
        },
        details: true,
      },
    });

    const data = retur.map((r) => ({
      sales_return_id: r.sales_return_id,
      sales_return_number: r.sales_return_number,
      date: r.return_datetime ? format(new Date(r.return_datetime), "d-M-yyyy HH:mm:ss")
        : "-",
      sales_number: r.sales_number_snapshot || '-',
      customer: r.customer_name_snapshot || 'Pelanggan Umum',
      operator: r.created_by_name_snapshot || r.creator?.full_name || '-',
      total_items: r.details.length,
      total_quantity: r.details.reduce((sum, detail) => sum + (Number(detail.return_quantity) || 0), 0),
      status: r.return_status || '-',
      reason: r.return_reason || '-',
    }));

    if (isPaginated || getAll) {
      const [totalCount, totalRows] = await prisma.$transaction([
        prisma.t_sales_return.count({ where }),
        prisma.t_sales_return.findMany({
          where,
          select: { details: { select: { return_quantity: true } } },
        }),
      ]);

      const totals = totalRows.reduce(
        (acc, row) => {
          acc.total_items += row.details.length;
          acc.total_quantity += row.details.reduce(
            (sum, detail) => sum + (Number(detail.return_quantity) || 0),
            0,
          );
          return acc;
        },
        { total_items: 0, total_quantity: 0 },
      );

      return NextResponse.json({
        data,
        totalCount,
        page,
        pageSize,
        totals,
      });
    }

    return NextResponse.json(data);
  } catch (error: any) {
    console.error('GET Laporan Retur Error:', error);
    return NextResponse.json({ message: 'Kesalahan server internal' }, { status: 500 });
  }
}
