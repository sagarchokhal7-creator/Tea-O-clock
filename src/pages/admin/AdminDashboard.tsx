import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  formatDateOnlyInTimezone,
  formatNPR,
  getRestaurantDateISO,
} from '../../lib/nepalTime';
import { Expense, ExpenseCategory, Message, Order, Review } from '../../types';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { downloadCsvSafely } from '../../lib/urlSafety';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import {
  Banknote,
  ShoppingBag,
  Inbox,
  TrendingUp,
  TrendingDown,
  Clock,
  ArrowRight,
  UtensilsCrossed,
  Star,
  FileText,
  HelpCircle,
  Plus,
  Trash2,
  Download,
  Receipt,
  Calendar,
  X,
  Image as ImageIcon,
  Settings,
} from 'lucide-react';

type PeriodFilter = 'today' | 'week' | 'month' | 'all' | 'custom';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Ingredients & Produce',
  'Tea, Coffee & Dairy',
  'Staff & Payroll',
  'Rent & Utilities',
  'Packaging & Supplies',
  'Marketing & Other',
];

function getLocalDateIsoInTz(isoTimestamp: string | undefined, timezone?: string): string {
  if (!isoTimestamp) return '';
  try {
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return isoTimestamp.slice(0, 10);
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'Asia/Kathmandu',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  } catch {
    return isoTimestamp.slice(0, 10);
  }
}

export const AdminDashboard: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const todayStr = getRestaurantDateISO(0, settings.timezone);
  const weekStartStr = getRestaurantDateISO(-6, settings.timezone);
  const monthPrefix = todayStr.slice(0, 7);

  const [period, setPeriod] = useState<PeriodFilter>('today');
  const [customStart, setCustomStart] = useState<string>(weekStartStr);
  const [customEnd, setCustomEnd] = useState<string>(todayStr);

  // Add Expense Modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState<boolean>(false);
  const [expTitle, setExpTitle] = useState<string>('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Ingredients & Produce');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expDate, setExpDate] = useState<string>(todayStr);
  const [expPaymentMethod, setExpPaymentMethod] = useState<'cash' | 'bank_qr' | 'card'>('cash');
  const [expNote, setExpNote] = useState<string>('');
  const [savingExpense, setSavingExpense] = useState<boolean>(false);

  // Delete Expense state
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<boolean>(false);

  useEffect(() => {
    setExpDate((prev) => prev || todayStr);
  }, [todayStr]);

  useEffect(() => {
    let loaded = 0;
    const markLoaded = () => {
      loaded += 1;
      if (loaded >= 4) setLoading(false);
    };

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Order), id: d.id }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setOrders(list);
        markLoaded();
      },
      (err) => {
        const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        if (!msg.includes('permission') && !msg.includes('insufficient')) {
          showToast({
            type: 'error',
            title: 'Orders Load Failed',
            message: getReadableFirestoreError(err),
          });
        }
        markLoaded();
      }
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, 'expenses'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Expense), id: d.id }))
          .sort((a, b) => {
            const byDate = (b.date || '').localeCompare(a.date || '');
            if (byDate !== 0) return byDate;
            return (b.createdAt || '').localeCompare(a.createdAt || '');
          });
        setExpenses(list);
        markLoaded();
      },
      (err) => {
        if (import.meta.env.DEV) console.warn('Expenses listener error:', err);
        markLoaded();
      }
    );

    const unsubMsg = onSnapshot(
      query(collection(db, 'messages'), limit(200)),
      (snap) => {
        setMessages(snap.docs.map((d) => ({ ...(d.data() as Message), id: d.id })));
        markLoaded();
      },
      (err) => {
        if (import.meta.env.DEV) console.warn('Messages listener error:', err);
        markLoaded();
      }
    );

    const unsubRev = onSnapshot(
      query(collection(db, 'reviews'), limit(200)),
      (snap) => {
        setReviews(snap.docs.map((d) => ({ ...(d.data() as Review), id: d.id })));
        markLoaded();
      },
      (err) => {
        if (import.meta.env.DEV) console.warn('Reviews listener error:', err);
        markLoaded();
      }
    );

    return () => {
      unsubOrders();
      unsubExpenses();
      unsubMsg();
      unsubRev();
    };
  }, [showToast]);

  const matchesPeriod = useMemo(() => {
    return (dateStr: string): boolean => {
      if (!dateStr) return period === 'all';
      if (period === 'all') return true;
      if (period === 'today') return dateStr === todayStr;
      if (period === 'week') return dateStr >= weekStartStr && dateStr <= todayStr;
      if (period === 'month') return dateStr.startsWith(monthPrefix);
      if (period === 'custom') {
        const start = customStart <= customEnd ? customStart : customEnd;
        const end = customStart <= customEnd ? customEnd : customStart;
        return (!start || dateStr >= start) && (!end || dateStr <= end);
      }
      return true;
    };
  }, [period, todayStr, weekStartStr, monthPrefix, customStart, customEnd]);

  const periodOrders = useMemo(
    () =>
      orders.filter((o) =>
        matchesPeriod(getLocalDateIsoInTz(o.createdAt, settings.timezone))
      ),
    [orders, matchesPeriod, settings.timezone]
  );

  const periodValidOrders = useMemo(
    () => periodOrders.filter((o) => o.status !== 'Cancelled'),
    [periodOrders]
  );

  const periodExpenses = useMemo(
    () => expenses.filter((e) => matchesPeriod(e.date)),
    [expenses, matchesPeriod]
  );

  const periodRevenue = useMemo(
    () => periodValidOrders.reduce((sum, o) => sum + (o.total || 0), 0),
    [periodValidOrders]
  );

  const periodExpenseTotal = useMemo(
    () => periodExpenses.reduce((sum, e) => sum + (e.amount || 0), 0),
    [periodExpenses]
  );

  const netProfit = periodRevenue - periodExpenseTotal;
  const profitMarginPct =
    periodRevenue > 0 ? Math.round((netProfit / periodRevenue) * 100) : 0;

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'Pending' ||
          o.status === 'Confirmed' ||
          o.status === 'Preparing' ||
          o.status === 'Ready'
      ),
    [orders]
  );

  const completedPeriodCount = periodOrders.filter((o) => o.status === 'Completed').length;
  const cancelledPeriodCount = periodOrders.filter((o) => o.status === 'Cancelled').length;
  const pendingReviews = reviews.filter((r) => r.status === 'pending');
  const unreadMessages = messages.filter((m) => !m.isRead);

  const topItems = useMemo(() => {
    const itemCounts: Record<string, { name: string; count: number; revenue: number }> = {};
    periodValidOrders.forEach((o) => {
      o.items?.forEach((it) => {
        if (!itemCounts[it.name]) {
          itemCounts[it.name] = { name: it.name, count: 0, revenue: 0 };
        }
        itemCounts[it.name].count += it.quantity;
        itemCounts[it.name].revenue += it.price * it.quantity;
      });
    });
    return Object.values(itemCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [periodValidOrders]);

  const periodLabel =
    period === 'today'
      ? `Today (${todayStr})`
      : period === 'week'
      ? `Last 7 Days (${weekStartStr} to ${todayStr})`
      : period === 'month'
      ? `This Month (${monthPrefix})`
      : period === 'custom'
      ? `${customStart} to ${customEnd}`
      : 'All Recorded History';

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading || !isAdmin || savingExpense) return;
    const cleanTitle = expTitle.trim();
    const numericAmount = Number(expAmount);

    if (!cleanTitle) {
      showToast({ type: 'error', title: 'Missing Title', message: 'Enter what this expense was for.' });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      showToast({
        type: 'error',
        title: 'Invalid Amount',
        message: 'Enter a valid amount between 1 and 10,000,000.',
      });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expDate)) {
      showToast({ type: 'error', title: 'Invalid Date', message: 'Choose a valid expense date.' });
      return;
    }

    const newId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const payload: Expense = stripUndefined({
      id: newId,
      title: cleanTitle.slice(0, 150),
      category: expCategory,
      amount: Math.round(numericAmount * 100) / 100,
      date: expDate,
      paymentMethod: expPaymentMethod,
      ...(expNote.trim() ? { note: expNote.trim().slice(0, 400) } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      setSavingExpense(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'expenses', newId), payload);
      showToast({
        type: 'success',
        title: 'Expense Recorded',
        message: `${cleanTitle} (${formatNPR(payload.amount)}) added.`,
      });
      setExpTitle('');
      setExpAmount('');
      setExpNote('');
      setExpenseModalOpen(false);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to Save Expense',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setSavingExpense(false);
    }
  };

  const handleConfirmDeleteExpense = async () => {
    if (!deleteTarget || authLoading || !isAdmin) return;
    try {
      setDeletingExpense(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'expenses', deleteTarget.id));
      showToast({
        type: 'info',
        title: 'Expense Deleted',
        message: `Removed "${deleteTarget.title}".`,
      });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setDeletingExpense(false);
    }
  };

  const handleDownloadProfitReport = () => {
    const headers = ['Type', 'Date', 'Reference / Title', 'Category / Status', 'Payment', 'Amount (NPR)', 'Notes'];
    const rows: unknown[][] = [
      ['SUMMARY', todayStr, `Period: ${periodLabel}`, 'Sales Revenue', '-', periodRevenue, `${periodValidOrders.length} valid orders`],
      ['SUMMARY', todayStr, `Period: ${periodLabel}`, 'Total Expenses', '-', -periodExpenseTotal, `${periodExpenses.length} expense entries`],
      ['SUMMARY', todayStr, `Period: ${periodLabel}`, 'Net Profit', '-', netProfit, `${profitMarginPct}% margin`],
      ...periodOrders.map((o) => [
        'ORDER',
        getLocalDateIsoInTz(o.createdAt, settings.timezone),
        `#${o.id.slice(0, 8).toUpperCase()} - ${o.customerName}`,
        o.status,
        o.paymentMethod,
        o.status === 'Cancelled' ? 0 : o.total,
        o.items?.map((i) => `${i.quantity}x ${i.name}`).join('; ') || '',
      ]),
      ...periodExpenses.map((ex) => [
        'EXPENSE',
        ex.date,
        ex.title,
        ex.category,
        ex.paymentMethod || 'cash',
        -ex.amount,
        ex.note || '',
      ]),
    ];

    downloadCsvSafely(
      `tea_oclock_profit_report_${period}_${todayStr}.csv`,
      headers,
      rows
    );
    showToast({
      type: 'success',
      title: 'Report Downloaded',
      message: `Exported sales, expenses, and net profit CSV for ${periodLabel}.`,
    });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            Operations, Sales & Profit Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Live orders, daily revenue, operating expenses, and net profit for {settings.brandName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExpenseModalOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold text-xs flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4 text-red-600" />
            <span>Log Expense</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadProfitReport}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-bold text-xs flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
            <span>Export Report (CSV)</span>
          </button>

          <Link
            to="/admin/orders"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-2 transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Live Orders ({pendingOrders.length})</span>
          </Link>
        </div>
      </div>

      {/* Period Filter Strip */}
      <div className="bg-white dark:bg-zinc-900 p-3.5 sm:p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom Dates' },
            ] as { id: PeriodFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                period === tab.id
                  ? 'bg-zinc-950 dark:bg-red-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {period === 'custom' ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-4 h-4 text-zinc-400 hidden sm:inline" />
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              aria-label="Start date"
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
            />
            <span className="text-zinc-400">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              aria-label="End date"
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs"
            />
          </div>
        ) : (
          <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
            Showing: {periodLabel}
          </span>
        )}
      </div>

      {/* Financial & Ops KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Banknote className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Sales Revenue</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums truncate">
              {formatNPR(periodRevenue)}
            </h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {periodValidOrders.length} valid orders
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Expenses</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums truncate">
              {formatNPR(periodExpenseTotal)}
            </h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {periodExpenses.length} expense {periodExpenses.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              netProfit >= 0
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-red-500/10 text-red-600 dark:text-red-400'
            }`}
          >
            {netProfit >= 0 ? (
              <TrendingUp className="w-6 h-6" />
            ) : (
              <TrendingDown className="w-6 h-6" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Net Profit</p>
            <h3
              className={`font-serif text-2xl font-bold tabular-nums truncate ${
                netProfit >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {netProfit < 0 ? `-${formatNPR(Math.abs(netProfit))}` : formatNPR(netProfit)}
            </h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {periodRevenue > 0 ? `${profitMarginPct}% margin` : 'No sales in period'}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <Inbox className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">Kitchen & Inbox</p>
            <h3 className="font-serif text-2xl font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
              {pendingOrders.length} active
            </h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {unreadMessages.length} msgs · {pendingReviews.length} reviews
            </span>
          </div>
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-zinc-500">Orders in Period</span>
          <span className="font-bold text-zinc-950 dark:text-white tabular-nums">
            {periodOrders.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-zinc-500">Completed</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {completedPeriodCount}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-zinc-500">Cancelled</span>
          <span className="font-bold text-red-600 dark:text-red-400 tabular-nums">
            {cancelledPeriodCount}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-zinc-500">Avg Order Value</span>
          <span className="font-bold text-zinc-950 dark:text-white tabular-nums">
            {periodValidOrders.length > 0
              ? formatNPR(Math.round(periodRevenue / periodValidOrders.length))
              : formatNPR(0)}
          </span>
        </div>
      </div>

      {/* Main 2-column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Left Column: Live Orders + Expense Ledger */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {/* Recent Live Orders */}
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
                Recent Live Orders
              </h2>
              <Link
                to="/admin/orders"
                className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 min-h-[36px]"
              >
                <span>View all orders</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <TableSkeleton rows={4} />
            ) : orders.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-zinc-500 dark:text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                      <th className="pb-2.5 font-semibold">Order ID</th>
                      <th className="pb-2.5 font-semibold">Customer</th>
                      <th className="pb-2.5 font-semibold">Type</th>
                      <th className="pb-2.5 font-semibold">Total</th>
                      <th className="pb-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {orders.slice(0, 6).map((order) => (
                      <tr key={order.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 font-mono font-bold text-zinc-950 dark:text-zinc-100">
                          #{order.id.slice(0, 6).toUpperCase()}
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                            {order.customerName}
                          </p>
                          <p className="text-xs text-zinc-500">{order.customerPhone}</p>
                        </td>
                        <td className="py-3 uppercase text-xs font-semibold text-zinc-500">
                          {order.orderType} {order.tableNo ? `(${order.tableNo})` : ''}
                        </td>
                        <td className="py-3 font-serif font-bold text-zinc-950 dark:text-zinc-100 tabular-nums">
                          {formatNPR(order.total)}
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold uppercase ${
                              order.status === 'Pending'
                                ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                                : order.status === 'Preparing'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                                : order.status === 'Ready'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : order.status === 'Cancelled'
                                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Operating Expenses Ledger */}
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
                  Expense Ledger ({periodExpenses.length})
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Track daily ingredients, milk, tea, rent & staff costs for accurate net profit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Expense</span>
              </button>
            </div>

            {loading ? (
              <TableSkeleton rows={3} />
            ) : periodExpenses.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <Receipt className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto" />
                <p className="text-xs text-zinc-500">
                  No expenses logged for {periodLabel.toLowerCase()}.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-zinc-500 dark:text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                      <th className="pb-2.5 font-semibold">Date</th>
                      <th className="pb-2.5 font-semibold">Expense</th>
                      <th className="pb-2.5 font-semibold">Category</th>
                      <th className="pb-2.5 font-semibold">Amount</th>
                      <th className="pb-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {periodExpenses.slice(0, 12).map((exp) => (
                      <tr key={exp.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 text-zinc-500 whitespace-nowrap">
                          {formatDateOnlyInTimezone(exp.date, settings.timezone)}
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-zinc-950 dark:text-zinc-100">
                            {exp.title}
                          </p>
                          {exp.note && (
                            <p className="text-xs text-zinc-500 truncate max-w-[220px]">
                              {exp.note}
                            </p>
                          )}
                        </td>
                        <td className="py-3">
                          <span className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-3 font-serif font-bold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                          {formatNPR(exp.amount)}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(exp)}
                            className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            aria-label={`Delete expense ${exp.title}`}
                            title="Delete expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Top Dishes + Quick Actions */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
            <h2 className="font-serif font-bold text-lg text-zinc-950 dark:text-zinc-100">
              Top Selling Dishes
            </h2>

            {topItems.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Items sold during the selected period will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {topItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                        {idx + 1}. {item.name}
                      </p>
                      <p className="text-xs text-zinc-500">{item.count} ordered</p>
                    </div>
                    <span className="font-bold text-red-600 dark:text-red-400 tabular-nums shrink-0">
                      {formatNPR(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-3 min-w-0">
            <h2 className="font-serif font-bold text-base text-zinc-950 dark:text-zinc-100">
              Quick Admin Actions
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <Link
                to="/admin/menu"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4 text-red-600 shrink-0" />
                <span>Add Menu Item</span>
              </Link>
              <Link
                to="/admin/settings"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <Clock className="w-4 h-4 text-red-600 shrink-0" />
                <span>Adjust Hours</span>
              </Link>
              <Link
                to="/admin/coupons"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <TrendingUp className="w-4 h-4 text-red-600 shrink-0" />
                <span>New Coupon</span>
              </Link>
              <Link
                to="/admin/gallery"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <Star className="w-4 h-4 text-red-600 shrink-0" />
                <span>Add Photo</span>
              </Link>
              <Link
                to="/admin/content"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <FileText className="w-4 h-4 text-red-600 shrink-0" />
                <span>Edit Pages</span>
              </Link>
              <Link
                to="/admin/faqs"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <HelpCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Manage FAQs</span>
              </Link>
              <Link
                to="/admin/settings#brand-logo"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <ImageIcon className="w-4 h-4 text-red-600 shrink-0" />
                <span>Update Logo</span>
              </Link>
              <Link
                to="/admin/settings"
                className="min-h-[44px] p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 font-semibold flex items-center gap-2 transition-colors"
              >
                <Settings className="w-4 h-4 text-red-600 shrink-0" />
                <span>Site Settings</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Add Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-zinc-950 dark:text-zinc-100">
                Log Restaurant Expense
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="w-11 h-11 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-3.5 text-sm">
              <div>
                <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                  Expense Title *
                </label>
                <input
                  type="text"
                  maxLength={150}
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Fresh milk & loose tea leaves"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                    Amount (Rs.) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10000000}
                    step="any"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="e.g. 1500"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                    Paid Via
                  </label>
                  <select
                    value={expPaymentMethod}
                    onChange={(e) =>
                      setExpPaymentMethod(e.target.value as 'cash' | 'bank_qr' | 'card')
                    }
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_qr">QR / Bank</option>
                    <option value="card">Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-xs text-zinc-700 dark:text-zinc-300 block mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="Supplier name, bill ref, or details..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 text-base sm:text-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={savingExpense}
                  onClick={() => setExpenseModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense || authLoading || !isAdmin}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingExpense ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Expense Entry"
        message={`Remove "${deleteTarget?.title || ''}" (${deleteTarget ? formatNPR(deleteTarget.amount) : ''}) from expense records?`}
        confirmLabel="Delete Expense"
        loading={deletingExpense}
        onConfirm={handleConfirmDeleteExpense}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
