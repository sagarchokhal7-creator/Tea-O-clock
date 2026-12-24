import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, updateDoc } from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
} from '../../lib/firebase';
import { Message, Subscriber } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { formatDateTimeInTimezone, getRestaurantDateISO } from '../../lib/nepalTime';
import { downloadCsvSafely } from '../../lib/urlSafety';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Mail, Phone, Trash2, CheckCircle2, Users, Download, Search } from 'lucide-react';

export const AdminMessages: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const { settings } = useSiteSettings();
  const [activeTab, setActiveTab] = useState<'inbox' | 'subscribers'>('inbox');

  const [messages, setMessages] = useState<Message[]>([]);
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [updatingMsgId, setUpdatingMsgId] = useState<string | null>(null);

  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [subSearch, setSubSearch] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<Subscriber | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsubMsgs = onSnapshot(
      query(collection(db, 'messages'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Message), id: d.id }))
          .sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
        setMessages(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        if (import.meta.env.DEV) {
          console.error('[AdminMessages] Failed to load messages:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load messages',
          message: getReadableFirestoreError(error),
        });
      }
    );

    const unsubSubs = onSnapshot(
      query(collection(db, 'subscribers'), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Subscriber), id: d.id }))
          .sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
        setSubscribers(list);
        setLoadingSubs(false);
      },
      (error) => {
        setLoadingSubs(false);
        if (import.meta.env.DEV) {
          console.error('[AdminMessages] Failed to load subscribers:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load subscribers',
          message: getReadableFirestoreError(error),
        });
      }
    );

    return () => {
      unsubMsgs();
      unsubSubs();
    };
  }, [showToast]);

  const handleToggleRead = async (msg: Message) => {
    if (updatingMsgId || authLoading) return;
    try {
      setUpdatingMsgId(msg.id);
      await ensureVerifiedAdminSession();
      const next = !msg.isRead;
      await updateDoc(doc(db, 'messages', msg.id), { isRead: next });
      showToast({
        type: 'info',
        title: next ? 'Marked as Read' : 'Marked as Unread',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Update Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setUpdatingMsgId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || authLoading) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'messages', deleteTarget.id));
      showToast({ type: 'info', title: 'Message deleted' });
      setDeleteTarget(null);
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteSub = async () => {
    if (!deleteSubTarget || deleting || authLoading) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'subscribers', deleteSubTarget.id));
      showToast({ type: 'info', title: 'Subscriber removed' });
      setDeleteSubTarget(null);
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        message: getReadableFirestoreError(error),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportSubscribersCSV = () => {
    if (subscribers.length === 0) return;
    downloadCsvSafely(
      `tea_oclock_subscribers_${getRestaurantDateISO(0, settings.timezone)}.csv`,
      ['Email', 'SubscribedAt'],
      subscribers.map((s) => [s.email || '', s.createdAt || ''])
    );
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;
  const filteredMessages = messages.filter((m) => {
    if (inboxFilter === 'unread') return !m.isRead;
    if (inboxFilter === 'read') return m.isRead;
    return true;
  });

  const filteredSubscribers = subscribers.filter((s) =>
    !subSearch.trim() ? true : s.email.toLowerCase().includes(subSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            Inquiries & Newsletter Subscribers
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Contact form inquiries from guests alongside your Tea Leaf Dispatch mailing list.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'inbox'
                ? 'bg-red-600 text-white'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>
              Inbox ({messages.length}
              {unreadCount > 0 ? ` • ${unreadCount} new` : ''})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('subscribers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeTab === 'subscribers'
                ? 'bg-red-600 text-white'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Subscribers ({subscribers.length})</span>
          </button>
        </div>
      </div>

      {activeTab === 'inbox' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs">
            {(['all', 'unread', 'read'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setInboxFilter(f)}
                className={`px-3.5 py-1.5 rounded-full font-bold capitalize transition-colors ${
                  inboxFilter === f
                    ? 'bg-red-600 text-white'
                    : 'bg-white dark:bg-zinc-900 text-zinc-500 border border-zinc-200 dark:border-zinc-800'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          {loading ? (
            <TableSkeleton rows={4} />
          ) : filteredMessages.length === 0 ? (
            <div className="p-12 text-center text-zinc-400 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800">
              <Mail className="w-8 h-8 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
              <p className="text-xs font-semibold">No messages in this view.</p>
            </div>
          ) : (
            filteredMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-4 sm:p-6 rounded-2xl bg-white dark:bg-zinc-900 border transition-all text-xs space-y-3 ${
                  !msg.isRead
                    ? 'border-red-500/50 shadow-md ring-1 ring-red-500/20'
                    : 'border-zinc-200/80 dark:border-zinc-800 shadow-xs'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                        {msg.name}
                      </h4>
                      {!msg.isRead && (
                        <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-bold text-[10px] uppercase">
                          Unread
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-zinc-400 text-[11px] mt-0.5">
                      <a
                        href={`mailto:${msg.email}`}
                        className="text-red-600 hover:underline flex items-center gap-1 break-all"
                      >
                        <Mail className="w-3 h-3 shrink-0" />
                        <span>{msg.email}</span>
                      </a>
                      {msg.phone && (
                        <a
                          href={`tel:${msg.phone}`}
                          className="text-zinc-500 hover:underline flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3 shrink-0" />
                          <span>{msg.phone}</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-[11px] text-zinc-400">
                      {msg.createdAt
                        ? formatDateTimeInTimezone(msg.createdAt, {
                            timezone: settings.timezone,
                            timeFormat: settings.timeFormat,
                          })
                        : 'Recent'}
                    </span>
                    <button
                      type="button"
                      disabled={authLoading || !isAdmin || updatingMsgId === msg.id}
                      onClick={() => handleToggleRead(msg)}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
                      title={msg.isRead ? 'Mark as Unread' : 'Mark as Read'}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 ${msg.isRead ? 'text-emerald-500' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      disabled={authLoading || !isAdmin}
                      onClick={() => setDeleteTarget(msg)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 disabled:opacity-50"
                      title="Delete message"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="font-bold text-zinc-900 dark:text-zinc-100 mb-1">
                    Subject: {msg.subject || 'General Inquiry'}
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {msg.message}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Search subscriber email..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <button
              type="button"
              onClick={handleExportSubscribersCSV}
              disabled={subscribers.length === 0}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
            {loadingSubs ? (
              <div className="p-6">
                <TableSkeleton rows={4} />
              </div>
            ) : filteredSubscribers.length === 0 ? (
              <div className="p-12 text-center text-zinc-400">
                <Users className="w-8 h-8 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
                <p className="text-xs font-semibold">No newsletter subscribers yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Email Address</th>
                      <th className="py-3 px-4 font-semibold">Subscribed On</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredSubscribers.map((sub) => (
                      <tr
                        key={sub.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                      >
                        <td className="py-3 px-4 font-bold text-zinc-900 dark:text-zinc-100">
                          <a href={`mailto:${sub.email}`} className="hover:underline">
                            {sub.email}
                          </a>
                        </td>
                        <td className="py-3 px-4 text-zinc-500">
                          {sub.createdAt
                            ? formatDateTimeInTimezone(sub.createdAt, {
                                timezone: settings.timezone,
                                timeFormat: settings.timeFormat,
                              })
                            : 'Recent'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={authLoading || !isAdmin}
                            onClick={() => setDeleteSubTarget(sub)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 disabled:opacity-50"
                            title="Remove subscriber"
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
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Message"
        message={`Delete inquiry from ${deleteTarget?.name || 'this guest'}?`}
        confirmLabel="Delete Message"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteSubTarget)}
        title="Remove Subscriber"
        message={`Remove ${deleteSubTarget?.email || 'this email'} from the newsletter list?`}
        confirmLabel="Remove Subscriber"
        loading={deleting}
        onConfirm={handleConfirmDeleteSub}
        onCancel={() => setDeleteSubTarget(null)}
      />
    </div>
  );
};
