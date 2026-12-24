import React, { useState, useEffect } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { PageContent, PageSection } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { ImageInput } from '../../components/admin/ImageInput';
import { mergePageContent } from '../../hooks/usePageContent';
import {
  db,
  ensureVerifiedAdminSession,
  getReadableFirestoreError,
  stripUndefined,
} from '../../lib/firebase';
import { isWebpageShareLink, normalizeImageUrl } from '../../lib/restaurantImages';
import { sanitizeImageUrl, sanitizeInternalOrExternalLink } from '../../lib/urlSafety';
import { TableSkeleton } from '../../components/common/SkeletonLoader';
import { Save, Eye, EyeOff, Sparkles, Plus, Trash2 } from 'lucide-react';

const PAGE_TABS: { id: string; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'menu', label: 'Menu' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'offers', label: 'Offers' },
  { id: 'faq', label: 'FAQ' },
  { id: 'contact', label: 'Contact' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Service' },
];

export const AdminContent: React.FC = () => {
  const { loading: authLoading, isAdmin } = useAuth();
  const { settings, updateSettings } = useSiteSettings();
  const { showToast } = useToast();
  const [selectedPage, setSelectedPage] = useState<string>('home');
  const [pageContent, setPageContent] = useState<PageContent>(() =>
    mergePageContent('home')
  );
  const [sloganDraft, setSloganDraft] = useState<string>(settings.tagline || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSloganDraft(settings.tagline || '');
  }, [settings.tagline]);

  useEffect(() => {
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'pages', selectedPage),
      (snap) => {
        if (snap.exists()) {
          setPageContent(
            mergePageContent(selectedPage, snap.data() as Partial<PageContent>)
          );
        } else {
          setPageContent(mergePageContent(selectedPage));
        }
        setLoading(false);
      },
      (err) => {
        showToast({
          type: 'error',
          title: 'Load Failed',
          message: getReadableFirestoreError(err),
        });
        setPageContent(mergePageContent(selectedPage));
        setLoading(false);
      }
    );

    return () => unsub();
  }, [selectedPage, showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading || !isAdmin || saving) return;

    if (!pageContent.title?.trim()) {
      showToast({ type: 'error', title: 'Page title is required' });
      return;
    }

    const sectionsInput = (pageContent.sections || []).slice(0, 30);
    for (const sec of sectionsInput) {
      if (typeof sec.imageUrl === 'string' && sec.imageUrl.trim()) {
        const cleaned = normalizeImageUrl(sec.imageUrl.trim());
        const safe = cleaned ? sanitizeImageUrl(cleaned) : '';
        if (!safe || isWebpageShareLink(cleaned)) {
          showToast({
            type: 'error',
            title: 'Invalid Section Image URL',
            message: `Check the image link in "${sec.name}". Paste a valid direct https:// image URL.`,
          });
          return;
        }
      }
      if (sec.extra && Array.isArray(sec.extra.cards)) {
        for (const c of sec.extra.cards) {
          if (typeof c.imageUrl === 'string' && c.imageUrl.trim()) {
            const cleanedC = normalizeImageUrl(c.imageUrl.trim());
            const safeC = cleanedC ? sanitizeImageUrl(cleanedC) : '';
            if (!safeC || isWebpageShareLink(cleanedC)) {
              showToast({
                type: 'error',
                title: 'Invalid Showcase Image URL',
                message: `Check the image link for "${c.title || 'showcase card'}" in "${sec.name}".`,
              });
              return;
            }
          }
        }
      }
      if (sec.extra && Array.isArray(sec.extra.members)) {
        for (const m of sec.extra.members) {
          if (typeof m.photoUrl === 'string' && m.photoUrl.trim()) {
            const cleanedM = normalizeImageUrl(m.photoUrl.trim());
            const safeM = cleanedM ? sanitizeImageUrl(cleanedM) : '';
            if (!safeM || isWebpageShareLink(cleanedM)) {
              showToast({
                type: 'error',
                title: 'Invalid Team Member Photo URL',
                message: `Check the photo link for "${m.name || 'team member'}".`,
              });
              return;
            }
          }
        }
      }
    }

    const normalizedSections = sectionsInput.map((sec) => {
      const nextSec = { ...sec };
      if (typeof nextSec.imageUrl === 'string') {
        const trimmedImg = nextSec.imageUrl.trim();
        nextSec.imageUrl = trimmedImg ? sanitizeImageUrl(normalizeImageUrl(trimmedImg)) : '';
      }
      if (typeof nextSec.buttonLink === 'string' && nextSec.buttonLink.trim()) {
        nextSec.buttonLink = sanitizeInternalOrExternalLink(nextSec.buttonLink, '#');
      }
      if (nextSec.extra && Array.isArray(nextSec.extra.cards)) {
        nextSec.extra = {
          ...nextSec.extra,
          cards: nextSec.extra.cards.map((c: any) => ({
            ...c,
            ...(c.imageUrl !== undefined
              ? {
                  imageUrl:
                    typeof c.imageUrl === 'string' && c.imageUrl.trim()
                      ? sanitizeImageUrl(normalizeImageUrl(c.imageUrl.trim()))
                      : '',
                }
              : {}),
          })),
        };
      }
      if (nextSec.extra && Array.isArray(nextSec.extra.members)) {
        nextSec.extra = {
          ...nextSec.extra,
          members: nextSec.extra.members.map((m: any) => ({
            ...m,
            photoUrl:
              typeof m.photoUrl === 'string' && m.photoUrl.trim()
                ? sanitizeImageUrl(normalizeImageUrl(m.photoUrl.trim()))
                : '',
          })),
        };
      }
      return nextSec;
    });

    const updated: PageContent = stripUndefined({
      ...pageContent,
      pageId: selectedPage,
      title: pageContent.title.trim().slice(0, 200),
      metaDescription: (pageContent.metaDescription || '').trim().slice(0, 500),
      sections: normalizedSections,
      updatedAt: new Date().toISOString(),
    });

    try {
      setSaving(true);
      await ensureVerifiedAdminSession();
      await setDoc(doc(db, 'pages', selectedPage), updated);
      if (selectedPage === 'home' && sloganDraft.trim() !== (settings.tagline || '').trim()) {
        await updateSettings({ tagline: sloganDraft.trim().slice(0, 200) });
      }
      setPageContent(updated);
      showToast({
        type: 'success',
        title: 'Content Saved!',
        message: `${selectedPage.toUpperCase()} page copy & visuals saved to Firestore.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: getReadableFirestoreError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (secId: string, updates: Partial<PageSection>) => {
    setPageContent((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === secId ? { ...s, ...updates } : s)),
    }));
  };

  const updateSectionExtra = (secId: string, extraUpdates: Record<string, any>) => {
    setPageContent((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === secId
          ? {
              ...s,
              extra: {
                ...(s.extra || {}),
                ...extraUpdates,
              },
            }
          : s
      ),
    }));
  };

  const renderExtraEditors = (sec: PageSection) => {
    if (!sec.extra) return null;
    const extra = sec.extra;

    return (
      <div className="space-y-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs">
        {/* Visit & Directions Label */}
        {extra.directionsButtonText !== undefined && (
          <div>
            <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
              Directions Button Label:
            </label>
            <input
              type="text"
              value={extra.directionsButtonText || ''}
              onChange={(e) =>
                updateSectionExtra(sec.id, { directionsButtonText: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            />
          </div>
        )}

        {/* Highlights / Photo Showcase Cards */}
        {Array.isArray(extra.cards) && (() => {
          const isPhotoCards =
            sec.id === 'spaces' ||
            extra.cards.some((c: { imageUrl?: string }) => c?.imageUrl !== undefined);
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-zinc-700 dark:text-zinc-300">
                  {isPhotoCards
                    ? `Showcase Photos (${extra.cards.length}):`
                    : `Highlight Cards (${extra.cards.length}):`}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    updateSectionExtra(sec.id, {
                      cards: [
                        ...extra.cards,
                        isPhotoCards
                          ? { imageUrl: '', title: 'New Space', desc: 'Short description' }
                          : { title: 'New Highlight', desc: 'Short description' },
                      ],
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isPhotoCards ? 'Add Photo' : 'Add Card'}</span>
                </button>
              </div>
              {extra.cards.length === 0 ? (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 italic">
                  All items removed. This section will stay hidden on the page until you add a new photo.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {extra.cards.map(
                    (card: { imageUrl?: string; title: string; desc: string }, idx: number) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-zinc-400">
                            {isPhotoCards ? `Photo #${idx + 1}` : `Card #${idx + 1}`}
                          </span>
                          {(isPhotoCards || extra.cards.length > 1) && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSectionExtra(sec.id, {
                                  cards: extra.cards.filter((_: any, i: number) => i !== idx),
                                })
                              }
                              className="text-red-500 hover:text-red-700"
                              title={isPhotoCards ? 'Delete photo' : 'Remove card'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {isPhotoCards && (
                          <ImageInput
                            label="Photo URL"
                            value={card.imageUrl || ''}
                            onChange={(val) => {
                              const next = [...extra.cards];
                              next[idx] = { ...next[idx], imageUrl: val };
                              updateSectionExtra(sec.id, { cards: next });
                            }}
                          />
                        )}
                        <input
                          type="text"
                          value={card.title || ''}
                          placeholder={isPhotoCards ? 'Photo Title' : 'Card Title'}
                          onChange={(e) => {
                            const next = [...extra.cards];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateSectionExtra(sec.id, { cards: next });
                          }}
                          className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                        />
                        <input
                          type="text"
                          value={card.desc || ''}
                          placeholder={isPhotoCards ? 'Photo Subtitle / Description' : 'Card Description'}
                          onChange={(e) => {
                            const next = [...extra.cards];
                            next[idx] = { ...next[idx], desc: e.target.value };
                            updateSectionExtra(sec.id, { cards: next });
                          }}
                          className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                        />
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Home Story Stats & Badge */}
        {extra.stat1Value !== undefined && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Stat 1 Value:
              </label>
              <input
                type="text"
                value={extra.stat1Value || ''}
                onChange={(e) => updateSectionExtra(sec.id, { stat1Value: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Stat 1 Label:
              </label>
              <input
                type="text"
                value={extra.stat1Label || ''}
                onChange={(e) => updateSectionExtra(sec.id, { stat1Label: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Stat 2 Value:
              </label>
              <input
                type="text"
                value={extra.stat2Value || ''}
                onChange={(e) => updateSectionExtra(sec.id, { stat2Value: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Stat 2 Label:
              </label>
              <input
                type="text"
                value={extra.stat2Label || ''}
                onChange={(e) => updateSectionExtra(sec.id, { stat2Label: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Floating Badge Label:
              </label>
              <input
                type="text"
                value={extra.badgeLabel || ''}
                onChange={(e) => updateSectionExtra(sec.id, { badgeLabel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Floating Badge Title:
              </label>
              <input
                type="text"
                value={extra.badgeTitle || ''}
                onChange={(e) => updateSectionExtra(sec.id, { badgeTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </div>
        )}

        {/* About Mission Extra */}
        {extra.secondParagraph !== undefined && (
          <div className="space-y-3">
            <div>
              <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                Second Paragraph:
              </label>
              <textarea
                rows={3}
                value={extra.secondParagraph || ''}
                onChange={(e) =>
                  updateSectionExtra(sec.id, { secondParagraph: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">Value Card 1 Title:</label>
                <input
                  type="text"
                  value={extra.card1Title || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { card1Title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Value Card 1 Subtitle:</label>
                <input
                  type="text"
                  value={extra.card1Desc || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { card1Desc: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Value Card 2 Title:</label>
                <input
                  type="text"
                  value={extra.card2Title || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { card2Title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Value Card 2 Subtitle:</label>
                <input
                  type="text"
                  value={extra.card2Desc || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { card2Desc: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
            </div>
          </div>
        )}

        {/* About Timeline Milestones */}
        {Array.isArray(extra.milestones) && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-zinc-700 dark:text-zinc-300">
                Milestones ({extra.milestones.length}):
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSectionExtra(sec.id, {
                    milestones: [
                      ...extra.milestones,
                      { year: '2026', title: 'New Milestone', desc: 'Milestone description' },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Milestone</span>
              </button>
            </div>
            <div className="space-y-2.5">
              {extra.milestones.map(
                (m: { year: string; title: string; desc: string }, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 space-y-2"
                  >
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        value={m.year || ''}
                        placeholder="Year"
                        onChange={(e) => {
                          const next = [...extra.milestones];
                          next[idx] = { ...next[idx], year: e.target.value };
                          updateSectionExtra(sec.id, { milestones: next });
                        }}
                        className="w-20 sm:w-24 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-bold"
                      />
                      <input
                        type="text"
                        value={m.title || ''}
                        placeholder="Milestone Title"
                        onChange={(e) => {
                          const next = [...extra.milestones];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateSectionExtra(sec.id, { milestones: next });
                        }}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSectionExtra(sec.id, {
                            milestones: extra.milestones.filter(
                              (_: any, i: number) => i !== idx
                            ),
                          })
                        }
                        className="p-1.5 text-red-500 hover:text-red-700 shrink-0"
                        title="Delete milestone"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={m.desc || ''}
                      placeholder="Milestone Description"
                      onChange={(e) => {
                        const next = [...extra.milestones];
                        next[idx] = { ...next[idx], desc: e.target.value };
                        updateSectionExtra(sec.id, { milestones: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* About Team Members */}
        {Array.isArray(extra.members) && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-zinc-700 dark:text-zinc-300">
                Team Members ({extra.members.length}):
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSectionExtra(sec.id, {
                    members: [
                      ...extra.members,
                      { name: 'New Team Member', role: 'Role / Specialty', photoUrl: '', bio: '' },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Member</span>
              </button>
            </div>
            <div className="space-y-3">
              {extra.members.map(
                (
                  member: { name: string; role: string; photoUrl: string; bio: string },
                  idx: number
                ) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-500">
                        Member #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSectionExtra(sec.id, {
                            members: extra.members.filter((_: any, i: number) => i !== idx),
                          })
                        }
                        className="text-red-500 hover:text-red-700 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={member.name || ''}
                        placeholder="Full Name"
                        onChange={(e) => {
                          const next = [...extra.members];
                          next[idx] = { ...next[idx], name: e.target.value };
                          updateSectionExtra(sec.id, { members: next });
                        }}
                        className="w-full min-w-0 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                      />
                      <input
                        type="text"
                        value={member.role || ''}
                        placeholder="Role / Title"
                        onChange={(e) => {
                          const next = [...extra.members];
                          next[idx] = { ...next[idx], role: e.target.value };
                          updateSectionExtra(sec.id, { members: next });
                        }}
                        className="w-full min-w-0 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                      />
                    </div>

                    <ImageInput
                      label="Portrait Photo URL"
                      value={member.photoUrl || ''}
                      onChange={(val) => {
                        const next = [...extra.members];
                        next[idx] = { ...next[idx], photoUrl: val };
                        updateSectionExtra(sec.id, { members: next });
                      }}
                    />

                    <textarea
                      rows={2}
                      value={member.bio || ''}
                      placeholder="Short biography..."
                      onChange={(e) => {
                        const next = [...extra.members];
                        next[idx] = { ...next[idx], bio: e.target.value };
                        updateSectionExtra(sec.id, { members: next });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* Contact Page Extra Fields */}
        {extra.hoursNote !== undefined && (
          <div className="space-y-3">
            <div>
              <label className="font-bold block mb-1">Opening Hours Note:</label>
              <input
                type="text"
                value={extra.hoursNote || ''}
                onChange={(e) => updateSectionExtra(sec.id, { hoursNote: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold block mb-1">Map Card Title:</label>
                <input
                  type="text"
                  value={extra.mapTitle || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { mapTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Map Card Subtitle:</label>
                <input
                  type="text"
                  value={extra.mapSubtitle || ''}
                  onChange={(e) => updateSectionExtra(sec.id, { mapSubtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                />
              </div>
            </div>
          </div>
        )}

        {Array.isArray(extra.subjects) && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-zinc-700 dark:text-zinc-300">
                Contact Form Inquiry Subjects ({extra.subjects.length}):
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSectionExtra(sec.id, {
                    subjects: [...extra.subjects, 'New Inquiry Topic'],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Subject</span>
              </button>
            </div>
            <div className="space-y-2">
              {extra.subjects.map((subj: string, idx: number) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={subj}
                    onChange={(e) => {
                      const next = [...extra.subjects];
                      next[idx] = e.target.value;
                      updateSectionExtra(sec.id, { subjects: next });
                    }}
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateSectionExtra(sec.id, {
                        subjects: extra.subjects.filter((_: any, i: number) => i !== idx),
                      })
                    }
                    className="p-1.5 text-red-500 hover:text-red-700 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Legal Pages Clauses (Privacy & Terms) */}
        {Array.isArray(extra.items) && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-zinc-700 dark:text-zinc-300">
                Legal Sections / Clauses ({extra.items.length}):
              </label>
              <button
                type="button"
                onClick={() =>
                  updateSectionExtra(sec.id, {
                    items: [
                      ...extra.items,
                      {
                        heading: `${extra.items.length + 1}. New Clause`,
                        body: 'Enter clause details here...',
                      },
                    ],
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Clause</span>
              </button>
            </div>
            <div className="space-y-3">
              {extra.items.map(
                (clause: { heading: string; body: string }, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={clause.heading || ''}
                        placeholder="Clause Heading"
                        onChange={(e) => {
                          const next = [...extra.items];
                          next[idx] = { ...next[idx], heading: e.target.value };
                          updateSectionExtra(sec.id, { items: next });
                        }}
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSectionExtra(sec.id, {
                            items: extra.items.filter((_: any, i: number) => i !== idx),
                          })
                        }
                        className="p-1.5 text-red-500 hover:text-red-700 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={clause.body || ''}
                      placeholder="Clause body text..."
                      onChange={(e) => {
                        const next = [...extra.items];
                        next[idx] = { ...next[idx], body: e.target.value };
                        updateSectionExtra(sec.id, { items: next });
                      }}
                      className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
          Website Content & Copy Editor
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          Edit headings, paragraphs, images, buttons, team bios, timelines, and legal policies for every page.
        </p>
      </div>

      {/* All 11 Page Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {PAGE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedPage(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              selectedPage === tab.id
                ? 'bg-red-600 text-white shadow-sm'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs space-y-4">
            <h3 className="font-serif font-bold text-base text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-red-600" />
              <span>SEO Title & Search Engine Meta Tags</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Page Browser Title:
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={pageContent.title || ''}
                  onChange={(e) => setPageContent({ ...pageContent, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  Meta Description:
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={pageContent.metaDescription || ''}
                  onChange={(e) =>
                    setPageContent({ ...pageContent, metaDescription: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>

          <div className="space-y-6">
            {pageContent.sections?.map((sec) => (
              <div
                key={sec.id}
                className="bg-white dark:bg-zinc-900 p-4 sm:p-6 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 shadow-xs space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h4 className="font-serif font-bold text-base text-zinc-900 dark:text-zinc-100">
                      {sec.name}
                    </h4>
                    <span className="text-[10px] uppercase font-mono font-bold text-zinc-400">
                      id: {sec.id}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateSection(sec.id, { visible: !sec.visible })}
                    className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                      sec.visible
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800'
                    }`}
                  >
                    {sec.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    <span>{sec.visible ? 'Section Visible' : 'Section Hidden'}</span>
                  </button>
                </div>

                {(sec.title !== undefined || sec.subtitle !== undefined) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    {selectedPage === 'home' && sec.id === 'hero' ? (
                      <div>
                        <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                          Slogan / Tagline (synced with Site Settings):
                        </label>
                        <input
                          type="text"
                          maxLength={200}
                          placeholder="e.g. Freshly steeped by Phewa Lake"
                          value={sloganDraft}
                          onChange={(e) => setSloganDraft(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                        />
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                          Updates the Home hero, Footer, and receipts. Leave blank to hide.
                        </p>
                      </div>
                    ) : (
                      sec.title !== undefined && (
                        <div>
                          <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                            Section Heading:
                          </label>
                          <input
                            type="text"
                            value={sec.title || ''}
                            onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                          />
                        </div>
                      )
                    )}

                    {sec.subtitle !== undefined && (
                      <div>
                        <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                          Sub-heading:
                        </label>
                        <input
                          type="text"
                          value={sec.subtitle || ''}
                          onChange={(e) => updateSection(sec.id, { subtitle: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                        />
                      </div>
                    )}
                  </div>
                )}

                {sec.description !== undefined && (
                  <div>
                    <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1 text-xs">
                      Paragraph / Description:
                    </label>
                    <textarea
                      rows={3}
                      value={sec.description || ''}
                      onChange={(e) => updateSection(sec.id, { description: e.target.value })}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                    />
                  </div>
                )}

                {sec.imageUrl !== undefined && (
                  <ImageInput
                    label="Section Feature / Background Image URL"
                    value={sec.imageUrl || ''}
                    onChange={(val) => updateSection(sec.id, { imageUrl: val })}
                  />
                )}

                {sec.buttonText !== undefined && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                        CTA Button Label:
                      </label>
                      <input
                        type="text"
                        value={sec.buttonText || ''}
                        onChange={(e) => updateSection(sec.id, { buttonText: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                        Button Link:
                      </label>
                      <input
                        type="text"
                        value={sec.buttonLink || ''}
                        onChange={(e) => updateSection(sec.id, { buttonLink: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
                      />
                    </div>
                  </div>
                )}

                {renderExtraEditors(sec)}
              </div>
            ))}
          </div>

          <div className="sticky bottom-4 z-20 flex justify-end">
            <button
              type="submit"
              disabled={saving || authLoading || !isAdmin}
              className="px-8 py-3.5 rounded-full bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-xs shadow-xl flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Changes...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
