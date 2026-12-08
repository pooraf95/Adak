'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Calendar,
  CreditCard,
  Crown,
  Lock,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/authContext';
import { getInvoices } from '@/lib/dataService';
import { formatNumber, formatShamsiDate, formatToman } from '@/lib/utils';
import { Invoice } from '@/types/database';

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'all' | 'custom';

interface ChartBucket {
  key: string;
  label: string;
  sales: number;
  profit: number;
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getInvoiceDateKey(invoice: Invoice): string {
  return toDateKey(new Date(invoice.created_at));
}

function getChartBuckets(invoices: Invoice[], isAllTime: boolean): ChartBucket[] {
  if (invoices.length === 0) return [];

  const now = new Date();
  const firstInvoiceDate = invoices.reduce<Date | null>((earliest, invoice) => {
    const date = new Date(invoice.created_at);
    return !earliest || date < earliest ? date : earliest;
  }, null);
  const latestDate = invoices.reduce<Date>((latest, invoice) => {
    const date = new Date(invoice.created_at);
    return date > latest ? date : latest;
  }, now);
  const firstDate = isAllTime
    ? new Date(latestDate.getFullYear(), latestDate.getMonth() - 11, 1)
    : firstInvoiceDate || now;
  const isDaily = !isAllTime && (latestDate.getTime() - firstDate.getTime()) / 86400000 <= 31;
  const buckets = new Map<string, ChartBucket>();

  if (isDaily) {
    const start = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate());
    const end = new Date(latestDate.getFullYear(), latestDate.getMonth(), latestDate.getDate());
    for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      const key = toDateKey(date);
      buckets.set(key, {
        key,
        label: new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short' }).format(date),
        sales: 0,
        profit: 0,
      });
    }
  } else {
    const start = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1);
    const end = new Date(latestDate.getFullYear(), latestDate.getMonth(), 1);
    for (const date = new Date(start); date <= end; date.setMonth(date.getMonth() + 1)) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, {
        key,
        label: new Intl.DateTimeFormat('fa-IR', { month: 'short', year: '2-digit' }).format(date),
        sales: 0,
        profit: 0,
      });
    }
  }

  invoices.forEach((invoice) => {
    const date = new Date(invoice.created_at);
    const key = isDaily
      ? toDateKey(date)
      : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.sales += Number(invoice.final_amount) || 0;
      bucket.profit += Number(invoice.net_profit) || 0;
    }
  });

  return [...buckets.values()].slice(-12);
}

export default function ReportsPage() {
  const { isAdmin, user } = useAuth();
  const [timeframe, setTimeframe] = useState<Timeframe>('daily');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return toDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState(() => toDateKey(new Date()));

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setLoading(true);
    setLoadError('');
    getInvoices()
      .then((data) => {
        if (active) setInvoices(data);
      })
      .catch((error: unknown) => {
        console.error('Failed to load report invoices:', error);
        if (active) setLoadError('دریافت اطلاعات گزارش با خطا روبه‌رو شد. لطفاً دوباره تلاش کنید.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const dateRangeError = timeframe === 'custom' && startDate && endDate && startDate > endDate;
  const filteredInvoices = useMemo(() => {
    const now = new Date();
    const today = toDateKey(now);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - 6);
    const weekStart = toDateKey(startOfWeek);
    const monthStart = toDateKey(new Date(now.getFullYear(), now.getMonth(), 1));

    return invoices.filter((invoice) => {
      const dateKey = getInvoiceDateKey(invoice);
      if (timeframe === 'daily') return dateKey === today;
      if (timeframe === 'weekly') return dateKey >= weekStart && dateKey <= today;
      if (timeframe === 'monthly') return dateKey >= monthStart && dateKey <= today;
      if (timeframe === 'custom') {
        return (!startDate || dateKey >= startDate) && (!endDate || dateKey <= endDate);
      }
      return true;
    });
  }, [endDate, invoices, startDate, timeframe]);

  const summary = useMemo(() => filteredInvoices.reduce(
    (result, invoice) => ({
      invoiceCount: result.invoiceCount + 1,
      grossSales: result.grossSales + (Number(invoice.final_amount) || 0),
      netProfit: result.netProfit + (Number(invoice.net_profit) || 0),
      totalDebt: result.totalDebt + (Number(invoice.debt_amount) || 0),
    }),
    { invoiceCount: 0, grossSales: 0, netProfit: 0, totalDebt: 0 },
  ), [filteredInvoices]);

  const topInvoices = useMemo(
    () => [...filteredInvoices]
      .sort((a, b) => Number(b.final_amount) - Number(a.final_amount))
      .slice(0, 10),
    [filteredInvoices],
  );

  const bestSellers = useMemo(() => {
    const products = new Map<string, { name: string; quantity: number; sales: number }>();
    filteredInvoices.forEach((invoice) => {
      (invoice.items || []).forEach((item) => {
        const key = item.product_id || item.product_name;
        const current = products.get(key) || { name: item.product_name, quantity: 0, sales: 0 };
        current.quantity += Number(item.quantity) || 0;
        current.sales += Number(item.total_price) || 0;
        products.set(key, current);
      });
    });
    return [...products.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
  }, [filteredInvoices]);

  const topCustomers = useMemo(() => {
    const customers = new Map<string, { name: string; invoices: number; sales: number }>();
    filteredInvoices.forEach((invoice) => {
      const key = invoice.customer_id || invoice.customer_name;
      const current = customers.get(key) || { name: invoice.customer_name, invoices: 0, sales: 0 };
      current.invoices += 1;
      current.sales += Number(invoice.final_amount) || 0;
      customers.set(key, current);
    });
    return [...customers.values()].sort((a, b) => b.sales - a.sales).slice(0, 5);
  }, [filteredInvoices]);

  const chartBuckets = useMemo(
    () => getChartBuckets(
      timeframe === 'all' ? invoices : filteredInvoices,
      timeframe === 'all',
    ),
    [filteredInvoices, invoices, timeframe],
  );
  const chartMax = Math.max(1, ...chartBuckets.flatMap((bucket) => [bucket.sales, bucket.profit]));

  const timeframeTitle = {
    daily: 'امروز',
    weekly: '۷ روز اخیر',
    monthly: 'ماه جاری',
    all: 'از ابتدای فعالیت',
    custom: 'بازه انتخابی',
  }[timeframe];

  if (!isAdmin) {
    return (
      <div className="mx-auto my-12 max-w-lg space-y-4 rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm sm:p-12">
        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
          <Lock className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-black text-slate-900">دسترسی محدود به مدیر بوتیک</h2>
        <p className="text-xs leading-relaxed text-slate-500 sm:text-sm">
          کاربر گرامی ({user?.name || 'پرسنل'})، گزارش‌های مالی فقط برای حساب کاربری مدیر بوتیک در دسترس است.
        </p>
        <Link href="/" className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-slate-800">
          <ArrowRight className="h-4 w-4" />
          بازگشت به صندوق و ثبت فاکتور
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-4">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-5 text-white shadow-xl sm:p-7">
        <div className="pointer-events-none absolute -left-12 -top-20 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[11px] font-semibold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              گزارش هوشمند عملکرد بوتیک
            </div>
            <h2 className="text-xl font-black sm:text-2xl">داشبورد فروش و سود آداک</h2>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">نمایی روشن از فروش، سود، مشتریان و کالاهای پرفروش شما</p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-black/20 p-1.5">
            {([
              ['daily', 'روزانه'],
              ['weekly', 'هفتگی'],
              ['monthly', 'ماهانه'],
              ['all', 'جمع کل'],
              ['custom', 'بازه دلخواه'],
            ] as [Timeframe, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTimeframe(key)}
                className={`rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                  timeframe === key
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {timeframe === 'custom' && (
          <div className="relative mt-5 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-3 sm:flex-row sm:items-end">
            <label className="flex-1 space-y-1.5 text-xs font-semibold text-slate-300">
              از تاریخ
              <span className="relative block">
                <Calendar className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 py-2.5 pr-9 pl-3 text-sm text-white outline-none focus:border-amber-400"
                />
              </span>
            </label>
            <label className="flex-1 space-y-1.5 text-xs font-semibold text-slate-300">
              تا تاریخ
              <span className="relative block">
                <Calendar className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-slate-900 py-2.5 pr-9 pl-3 text-sm text-white outline-none focus:border-amber-400"
                />
              </span>
            </label>
            {dateRangeError && <p className="text-xs font-semibold text-red-300">تاریخ شروع باید قبل از تاریخ پایان باشد.</p>}
          </div>
        )}
      </section>

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span>{loadError}</span>
          <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-red-100 p-2" aria-label="تلاش دوباره">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-lg shadow-emerald-900/10">
          <div className="absolute -left-5 -top-8 h-28 w-28 rounded-full bg-white/10" />
          <div className="relative flex items-center justify-between">
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-emerald-50">سود خالص</span>
            <TrendingUp className="h-5 w-5 text-emerald-100" />
          </div>
          <p className="relative mt-4 text-2xl font-black">{loading ? '…' : formatToman(summary.netProfit)}</p>
          <p className="relative mt-1 text-[11px] text-emerald-100">پس از کسر بهای خرید · {timeframeTitle}</p>
        </div>

        <MetricCard
          label="مجموع فروش"
          value={loading ? '…' : formatToman(summary.grossSales)}
          detail={`فروش ثبت‌شده · ${timeframeTitle}`}
          icon={ShoppingBag}
          iconClass="bg-amber-100 text-amber-700"
        />
        <MetricCard
          label="تعداد فاکتور"
          value={loading ? '…' : `${formatNumber(summary.invoiceCount)} فاکتور`}
          detail={summary.invoiceCount ? `میانگین هر فاکتور ${formatToman(summary.grossSales / summary.invoiceCount)}` : 'هنوز فاکتوری ثبت نشده'}
          icon={Receipt}
          iconClass="bg-blue-100 text-blue-700"
        />
        <MetricCard
          label="مانده نسیه فاکتورها"
          value={loading ? '…' : formatToman(summary.totalDebt)}
          detail="بدهی باقی‌مانده در فاکتورهای این بازه"
          icon={CreditCard}
          iconClass="bg-rose-100 text-rose-700"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 xl:col-span-3">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-extrabold text-slate-900">
                <BarChart3 className="h-5 w-5 text-emerald-600" />
                روند فروش و سود
              </h3>
              <p className="mt-1 text-[11px] text-slate-400">
                {timeframe === 'all' ? 'روند ماهانه در ۱۲ ماه اخیر · جمع کل آمار براساس تمام فاکتورهاست' : `تحلیل ${timeframeTitle}`}
              </p>
            </div>
            <div className="flex gap-3 text-[10px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />فروش</span>
              <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-400" />سود</span>
            </div>
          </div>
          {loading ? (
            <div className="h-52 animate-pulse rounded-2xl bg-slate-100" />
          ) : chartBuckets.length === 0 ? (
            <EmptyState text="برای این بازه هنوز داده‌ای برای نمایش نمودار نداریم." />
          ) : (
            <div className="flex h-52 items-end gap-2 overflow-x-auto border-b border-slate-100 px-1 pb-1 sm:gap-3">
              {chartBuckets.map((bucket) => (
                <div key={bucket.key} className="flex h-full min-w-[2.4rem] flex-1 flex-col items-center justify-end gap-2">
                  <div className="flex h-[80%] w-full items-end justify-center gap-1">
                    <div
                      title={`فروش ${bucket.label}: ${formatToman(bucket.sales)}`}
                      className="min-h-1 w-2.5 rounded-t-md bg-emerald-500 transition-all sm:w-4"
                      style={{ height: `${Math.max(bucket.sales > 0 ? 5 : 0, (bucket.sales / chartMax) * 100)}%` }}
                    />
                    <div
                      title={`سود ${bucket.label}: ${formatToman(bucket.profit)}`}
                      className="min-h-1 w-2.5 rounded-t-md bg-amber-400 transition-all sm:w-4"
                      style={{ height: `${Math.max(bucket.profit > 0 ? 5 : 0, (bucket.profit / chartMax) * 100)}%` }}
                    />
                  </div>
                  <span className="whitespace-nowrap text-[9px] text-slate-400">{bucket.label}</span>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2.5 text-xs">
            <span className="text-slate-500">سود از فروش این بازه</span>
            <span className="font-black text-emerald-700">
              {summary.grossSales ? `${formatNumber((summary.netProfit / summary.grossSales) * 100)}٪` : '۰٪'}
            </span>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 font-extrabold text-slate-900">
                <Crown className="h-5 w-5 text-amber-500" />
                ۱۰ فاکتور با بالاترین مبلغ
              </h3>
              <p className="mt-1 text-[11px] text-slate-400">به‌همراه نام مشتری · {timeframeTitle}</p>
            </div>
            <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-[10px] font-bold text-amber-700">{formatNumber(topInvoices.length)} فاکتور</span>
          </div>
          <div className="max-h-[17rem] space-y-2 overflow-y-auto pl-1">
            {loading ? (
              <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
            ) : topInvoices.length === 0 ? (
              <EmptyState text="در این بازه فاکتوری ثبت نشده است." />
            ) : topInvoices.map((invoice, index) => (
              <div key={invoice.id} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5">
                <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl text-xs font-black ${index === 0 ? 'bg-amber-400 text-slate-950' : 'bg-white text-slate-500'}`}>
                  {formatNumber(index + 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold text-slate-800">{invoice.customer_name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">فاکتور {formatNumber(invoice.invoice_number)} · {formatShamsiDate(invoice.created_at)}</p>
                </div>
                <span className="whitespace-nowrap text-xs font-black text-slate-900">{formatToman(invoice.final_amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 font-extrabold text-slate-900">
              <Package className="h-5 w-5 text-violet-600" />
              اجناس پرفروش
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">براساس تعداد فروش در {timeframeTitle}</p>
          </div>
          {bestSellers.length === 0 ? <EmptyState text="اطلاعات اقلام فاکتورها برای این بازه موجود نیست." /> : (
            <div className="space-y-3">
              {bestSellers.map((product, index) => {
                const maxQuantity = bestSellers[0]?.quantity || 1;
                return (
                  <div key={product.name}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate font-bold text-slate-700"><span className="ml-2 text-slate-400">{formatNumber(index + 1)}.</span>{product.name}</span>
                      <span className="whitespace-nowrap font-black text-slate-900">{formatNumber(product.quantity)} عدد <span className="font-medium text-slate-400">· {formatToman(product.sales)}</span></span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-gradient-to-l from-violet-500 to-indigo-400" style={{ width: `${(product.quantity / maxQuantity) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 font-extrabold text-slate-900">
              <Users className="h-5 w-5 text-sky-600" />
              مشتریان برتر
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">بیشترین میزان خرید در {timeframeTitle}</p>
          </div>
          {topCustomers.length === 0 ? <EmptyState text="در این بازه خریدی برای مشتریان ثبت نشده است." /> : (
            <div className="space-y-2">
              {topCustomers.map((customer, index) => (
                <div key={`${customer.name}-${index}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-white text-xs font-black text-sky-700">{formatNumber(index + 1)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-800">{customer.name}</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">{formatNumber(customer.invoices)} فاکتور</p>
                  </div>
                  <span className="whitespace-nowrap text-xs font-black text-slate-900">{formatToman(customer.sales)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-extrabold text-slate-900">
              <Receipt className="h-5 w-5 text-slate-600" />
              فاکتورهای این بازه
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">جزئیات مبلغ فروش، سود و مشتری</p>
          </div>
          <span className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-600">{formatNumber(filteredInvoices.length)} فاکتور</span>
        </div>
        {loading ? (
          <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
        ) : filteredInvoices.length === 0 ? (
          <EmptyState text="در این بازه زمانی فاکتوری ثبت نشده است." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-right text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-semibold text-slate-400">
                  <th className="px-3 py-2.5">شماره فاکتور</th>
                  <th className="px-3 py-2.5">مشتری</th>
                  <th className="px-3 py-2.5">تاریخ</th>
                  <th className="px-3 py-2.5">مبلغ فروش</th>
                  <th className="px-3 py-2.5">سود خالص</th>
                  <th className="px-3 py-2.5">وضعیت پرداخت</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.slice(0, 20).map((invoice) => (
                  <tr key={invoice.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/70">
                    <td className="px-3 py-3 font-mono font-bold text-slate-500">#{formatNumber(invoice.invoice_number)}</td>
                    <td className="px-3 py-3 font-bold text-slate-800">{invoice.customer_name}</td>
                    <td className="px-3 py-3 text-slate-500">{formatShamsiDate(invoice.created_at)}</td>
                    <td className="px-3 py-3 font-black text-slate-900">{formatToman(invoice.final_amount)}</td>
                    <td className="px-3 py-3 font-bold text-emerald-700">{formatToman(invoice.net_profit)}</td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                        invoice.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {invoice.payment_status === 'paid' ? 'تسویه‌شده' : invoice.payment_status === 'partial' ? 'پرداخت ناقص' : 'نسیه'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredInvoices.length > 20 && <p className="pt-3 text-center text-[11px] text-slate-400">۲۰ فاکتور از {formatNumber(filteredInvoices.length)} فاکتور نمایش داده شد.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  iconClass,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof ShoppingBag;
  iconClass: string;
}) {
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">{label}</span>
        <span className={`rounded-xl p-2 ${iconClass}`}><Icon className="h-5 w-5" /></span>
      </div>
      <p className="mt-4 text-xl font-black text-slate-900">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400">{detail}</p>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center">
      <BarChart3 className="mb-2 h-6 w-6 text-slate-300" />
      <p className="text-xs text-slate-400">{text}</p>
    </div>
  );
}
