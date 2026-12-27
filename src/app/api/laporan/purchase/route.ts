import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { format } from 'date-fns';

const sortFields = {
  purchase_number: 'purchase_number',
  date: 'purchase_datetime',
  supplier: 'supplier_name_snapshot',
  invoice_no: 'supplier_invoice_number',
  total: 'total_amount',
  user: 'created_by_name_snapshot',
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

    let where: Prisma.t_purchaseWhereInput = {};

    if (start || end) {
      where.purchase_datetime = {};
      if (start) {
        where.purchase_datetime.gte = new Date(`${start}T00:00:00.000Z`);
      }
      if (end) {
        where.purchase_datetime.lte = new Date(`${end}T23:59:59.999Z`);
      }
    }

    const search = searchParams.get('search')?.trim();
    if (search) {
      const searchConditions: Prisma.t_purchaseWhereInput[] = [
        { purchase_number: { contains: search } },
        { supplier_name_snapshot: { contains: search } },
        { supplier_invoice_number: { contains: search } },
        { created_by_name_snapshot: { contains: search } },
      ];
      const numericSearch = Number(search);
      if (Number.isFinite(numericSearch)) {
        searchConditions.push({ total_amount: numericSearch });
      }
      const dateRange = getSearchDateRange(search);
      if (dateRange) searchConditions.push({ purchase_datetime: dateRange });
      where = { AND: [where, { OR: searchConditions }] };
    }

    const requestedSort = searchParams.get('sortBy') ?? 'date';
    const sortField = Object.entries(sortFields).find(([key]) => key === requestedSort)?.[1] ?? 'purchase_datetime';
    const sortDirection = searchParams.get('sortDirection') === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.t_purchaseOrderByWithRelationInput[] = [
      { [sortField]: sortDirection },
      { purchase_id: 'desc' },
    ];

    const requestedPage = Number(searchParams.get('page') ?? 1);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const requestedPageSize = Number(searchParams.get('pageSize') ?? 10);
    const pageSize = [10, 25, 50, 100].includes(requestedPageSize) ? requestedPageSize : 10;

    const purchases = await prisma.t_purchase.findMany({
      where,
      orderBy,
      ...(isPaginated && !getAll ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      include: {
        supplier: true,
        creator: {
          select: {
            full_name: true,
            username: true,
          },
        },
      },
    });

    const data = purchases.map((p) => ({
      purchase_id: p.purchase_id,
      purchase_number: p.purchase_number,
      date: p.purchase_datetime ? format(new Date(p.purchase_datetime), "d-M-yyyy HH:mm:ss") : "-",
      supplier: p.supplier_name_snapshot || p.supplier?.supplier_name || '-',
      invoice_no: p.supplier_invoice_number || '-',
      total: Number(p.total_amount) || 0,
      user: p.created_by_name_snapshot || p.creator?.full_name || '-',
    }));

    if (isPaginated || getAll) {
      const [totalCount, totals] = await prisma.$transaction([
        prisma.t_purchase.count({ where }),
        prisma.t_purchase.aggregate({ where, _sum: { total_amount: true } }),
      ]);

      return NextResponse.json({
        data,
        totalCount,
        page,
        pageSize,
        totals: { total: Number(totals._sum.total_amount) || 0 },
      });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('GET Laporan Purchase Error:', error);
    return NextResponse.json({ message: 'Kesalahan server internal' }, { status: 500 });
  }
}
