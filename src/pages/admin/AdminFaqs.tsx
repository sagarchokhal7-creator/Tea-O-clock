import React, { useState, useEffect } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc } from 'firebase/firestore';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { FaqItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Plus, Trash2, Edit2, HelpCircle, X } from 'lucide-react';

export const AdminFaqs: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { showToast } = useToast();
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingFaq, setEditingFaq] = useState<Partial<FaqItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FaqItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'faqs'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as FaqItem), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setFaqs(list);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        if (import.meta.env.DEV) {
          console.error('[AdminFaqs] Failed to load FAQs:', error);
        }
        showToast({
          type: 'error',
          title: 'Failed to load FAQs',
          message: getReadableFirestoreError(error),
        });
      }
    );
    return () => unsub();
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || authLoading) return;
    setFormError('');

    const question = (editingFaq?.question?.trim() || '').slice(0, 300);
    const answer = (editingFaq?.answer?.trim() || '').slice(0, 1500);

    if (!question) {
      setFormError('Question is required.');
      return;
    }
    if (!answer) {
      setFormError('Answer is required.');
      return;
    }

    const parsedOrder = Number(editingFaq?.sortOrder ?? faqs.length + 1);
    const sortOrder = Math.min(10000, Math.max(0, Math.round(Number.isFinite(parsedOrder) ? parsedOrder : faqs.length + 1)));

    const id = editingFaq?.id || `faq-${Date.now()}`;
    const payload: FaqItem = stripUndefined({
      id,
      question,
      answer,
      sortOrder,
      active: editingFaq?.active !== false,
      createdAt: editingFaq?.createdAt || new Date().toISOString(),
    });

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'faqs', id), payload);
      showToast({
        type: 'success',
        title: editingFaq?.id ? 'FAQ Updated' : 'FAQ Added',
      });
      setEditingFaq(null);
    } catch (error) {
      const msg = getReadableFirestoreError(error);
      setFormError(msg);
      showToast({ type: 'error', title: 'Save Failed', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || authLoading) return;
    try {
      setDeleting(true);
      await ensureVerifiedAdminSession();
      await deleteDoc(doc(db, 'faqs', deleteTarget.id));
      showToast({ type: 'info', title: 'FAQ deleted' });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
            FAQ Manager
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            Manage frequently asked questions displayed on your public Help & FAQ page.
          </p>
        </div>

        <button
          type="button"
          disabled={authLoading || !isAdmin}
          onClick={() => {
            setFormError('');
            setEditingFaq({
              question: '',
              answer: '',
              sortOrder: faqs.length + 1,
              active: true,
            });
          }}
          className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 shadow disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Add FAQ</span>
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : faqs.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-zinc-400">
          <HelpCircle className="w-10 h-10 mx-auto mb-2 text-zinc-300 dark:text-zinc-600" />
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
            No FAQs published yet.
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Click "Add FAQ" to answer common guest questions about sourcing, menu items, and delivery.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {faqs.map((faq) => (
            <div
              key={faq.id}
              className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 shadow-xs flex flex-col sm:flex-row sm:items-start justify-between gap-4 text-xs"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono text-zinc-400">#{faq.sortOrder}</span>
                  <h4 className="font-serif font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {faq.question}
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                      faq.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                    }`}
                  >
                    {faq.active ? 'Published' : 'Hidden'}
                  </span>
                </div>
                <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">{faq.answer}</p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={authLoading || !isAdmin}
                  onClick={() => {
                    setFormError('');
                    setEditingFaq(faq);
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                  title="Edit FAQ"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={authLoading || !isAdmin}
                  onClick={() => setDeleteTarget(faq)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                  title="Delete FAQ"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingFaq && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="bg-white dark:bg-zinc-900 max-w-md w-full max-h-[90vh] overflow-y-auto my-auto rounded-2xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-serif font-bold text-base">
                {editingFaq.id ? 'Edit FAQ' : 'Add FAQ Item'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingFaq(null)}
                className="text-zinc-400 hover:text-zinc-600 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="font-bold block mb-1">Question:</label>
                <input
                  type="text"
                  maxLength={300}
                  value={editingFaq.question || ''}
                  onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                  placeholder="e.g. Where do you source your teas from?"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Answer:</label>
                <textarea
                  rows={4}
                  maxLength={1500}
                  value={editingFaq.answer || ''}
                  onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
                  placeholder="Provide a clear, helpful answer..."
                  required
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="font-bold block mb-1">Sort Order:</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={editingFaq.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingFaq({ ...editingFaq, sortOrder: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer font-bold sm:pt-4">
                  <input
                    type="checkbox"
                    checked={editingFaq.active !== false}
                    onChange={(e) => setEditingFaq({ ...editingFaq, active: e.target.checked })}
                    className="rounded text-red-600"
                  />
                  <span>Published</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditingFaq(null)}
                  className="px-3 py-1.5 text-zinc-500 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || authLoading || !isAdmin}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save FAQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete FAQ"
        message={`Delete "${deleteTarget?.question || 'this FAQ'}"?`}
        confirmLabel="Delete FAQ"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
