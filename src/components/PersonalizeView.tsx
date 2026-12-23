import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Lock,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORY_COLOR_META,
  DEFAULT_CARDS,
  DEFAULT_CATEGORIES,
  ICON_OPTIONS,
} from '../data/defaultVocabulary';
import { getCardText, getCategoryLabel } from '../data/teluguTranslations';
import {
  AppSettings,
  BackupPayload,
  CategoryColorRole,
  EmergencyContact,
  VocabCard,
  VocabCategory,
} from '../types';
import {
  isValidPhoneInput,
  sanitizeImageDataUrl,
  sanitizePhoneHref,
  sanitizeSmsHref,
} from '../utils/security';
import {
  createBackupFile,
  parseBackupFile,
  resizeImageToDataUrl,
} from '../utils/storage';
import { AACPictogram, AAC_PICTOGRAM_IDS } from './AACPictogram';
import { SymbolIcon } from './SymbolIcon';

interface PersonalizeViewProps {
  categories: VocabCategory[];
  cards: VocabCard[];
  settings: AppSettings;
  onUpdateCategories: (next: VocabCategory[]) => void;
  onUpdateCards: (next: VocabCard[]) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreBackup: (payload: BackupPayload) => void;
  onLockCaregiver?: () => void;
}

const COLOR_ROLES = Object.keys(CATEGORY_COLOR_META) as CategoryColorRole[];

export const PersonalizeView: React.FC<PersonalizeViewProps> = ({
  categories,
  cards,
  settings,
  onUpdateCategories,
  onUpdateCards,
  onUpdateSettings,
  onRestoreBackup,
  onLockCaregiver,
}) => {

  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    categories[0]?.id || 'phrases'
  );
  const [editingCard, setEditingCard] = useState<VocabCard | null>(null);
  const [isNewCard, setIsNewCard] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState<CategoryColorRole>('custom');

  // Saved emergency & caregiver contacts editor state
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactError, setContactError] = useState('');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const savedContacts = useMemo<EmergencyContact[]>(() => {
    const list = settings.emergencyContacts || [];
    if (list.length > 0) return list;
    if (settings.emergencyContactName.trim() || settings.emergencyContactPhone.trim()) {
      return [
        {
          id: 'contact-primary',
          name: settings.emergencyContactName.trim() || 'Caregiver',
          phone: settings.emergencyContactPhone.trim(),
          isPrimary: true,
        },
      ];
    }
    return [];
  }, [settings.emergencyContacts, settings.emergencyContactName, settings.emergencyContactPhone]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const categoryCards = useMemo(
    () =>
      cards
        .filter((c) => c.categoryId === activeCategoryId)
        .sort((a, b) => a.order - b.order),
    [cards, activeCategoryId]
  );

  const flash = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3200);
  };

  const commitContacts = (nextList: EmergencyContact[]) => {
    const primary = nextList.find((c) => c.isPrimary) || nextList[0];
    onUpdateSettings({
      emergencyContacts: nextList,
      emergencyContactName: primary?.name || '',
      emergencyContactPhone: primary?.phone || '',
    });
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = contactName.trim();
    const cleanPhone = contactPhone.trim();
    const cleanRelation = contactRelation.trim();
    if (!cleanName || !cleanPhone) {
      setContactError('Please enter both a name and a phone number.');
      return;
    }
    if (!isValidPhoneInput(cleanPhone)) {
      setContactError('Please enter a valid phone number (digits, spaces, +, -, or parentheses).');
      return;
    }
    setContactError('');

    if (editingContactId) {
      const nextList = savedContacts.map((c) =>
        c.id === editingContactId
          ? {
              ...c,
              name: cleanName,
              phone: cleanPhone,
              relation: cleanRelation || undefined,
            }
          : c
      );
      commitContacts(nextList);
      setEditingContactId(null);
      flash('Contact updated.');
    } else {
      const newContact: EmergencyContact = {
        id: `contact-${Date.now()}`,
        name: cleanName,
        phone: cleanPhone,
        relation: cleanRelation || undefined,
        isPrimary: savedContacts.length === 0,
      };
      commitContacts([...savedContacts, newContact]);
      flash(`${cleanName} added to contacts.`);
    }

    setContactName('');
    setContactPhone('');
    setContactRelation('');
  };

  const handleSetPrimaryContact = (id: string) => {
    const nextList = savedContacts.map((c) => ({ ...c, isPrimary: c.id === id }));
    commitContacts(nextList);
    flash('Primary contact updated.');
  };

  const handleEditContact = (contact: EmergencyContact) => {
    setEditingContactId(contact.id);
    setContactName(contact.name);
    setContactPhone(contact.phone);
    setContactRelation(contact.relation || '');
    setContactError('');
  };

  const handleDeleteContact = (id: string) => {
    const remaining = savedContacts.filter((c) => c.id !== id);
    if (remaining.length > 0 && !remaining.some((c) => c.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true };
    }
    commitContacts(remaining);
    if (editingContactId === id) {
      setEditingContactId(null);
      setContactName('');
      setContactPhone('');
      setContactRelation('');
    }
    flash(
      remaining.length < 2
        ? 'Contact removed. Add at least 2 Help Call contacts for simultaneous alerts.'
        : 'Contact removed.'
    );
  };

  const handleMoveContact = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= savedContacts.length) return;
    const nextList = [...savedContacts];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(target, 0, moved);
    commitContacts(nextList);
  };

  const openAddCard = () => {
    const cat = sortedCategories.find((c) => c.id === activeCategoryId);
    setIsNewCard(true);
    setEditingCard({
      id: `card-${Date.now()}`,
      categoryId: activeCategoryId,
      label: '',
      spokenText: '',
      colorRole: cat?.colorRole || 'custom',
      icon: 'star',
      order: categoryCards.length,
    });
  };

  const openEditCard = (card: VocabCard) => {
    setIsNewCard(false);
    setEditingCard({ ...card });
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    const label = editingCard.label.trim();
    if (!label) return;
    const normalized: VocabCard = {
      ...editingCard,
      label,
      spokenText: editingCard.spokenText.trim() || label,
      labelTe: editingCard.labelTe?.trim() || undefined,
      spokenTextTe: editingCard.spokenTextTe?.trim() || undefined,
    };

    if (isNewCard) {
      onUpdateCards([...cards, normalized]);
      flash(`Added "${normalized.label}"`);
    } else {
      onUpdateCards(cards.map((c) => (c.id === normalized.id ? normalized : c)));
      flash(`Updated "${normalized.label}"`);
    }
    setEditingCard(null);
  };

  const handleDeleteCard = (id: string, label: string) => {
    onUpdateCards(cards.filter((c) => c.id !== id));
    flash(`Removed "${label}"`);
  };

  const handleToggleHide = (card: VocabCard) => {
    onUpdateCards(
      cards.map((c) => (c.id === card.id ? { ...c, hidden: !c.hidden } : c))
    );
  };

  const handleMoveCard = (card: VocabCard, direction: -1 | 1) => {
    const idx = categoryCards.findIndex((c) => c.id === card.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= categoryCards.length) return;
    const reordered = [...categoryCards];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const orderMap = new Map<string, number>();
    reordered.forEach((c, i) => orderMap.set(c.id, i));
    onUpdateCards(
      cards.map((c) => (orderMap.has(c.id) ? { ...c, order: orderMap.get(c.id)! } : c))
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingCard) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 260);
      setEditingCard({ ...editingCard, imageDataUrl: dataUrl });
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not load that image file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCategoryName.trim();
    if (!label) return;
    const id = `cat-${Date.now()}`;
    const nextCat: VocabCategory = {
      id,
      label,
      colorRole: newCategoryColor,
      icon: 'star',
      order: categories.length,
    };
    onUpdateCategories([...categories, nextCat]);
    setActiveCategoryId(id);
    setNewCategoryName('');
    flash(`Created category "${label}"`);
  };

  const handleDeleteCategory = (cat: VocabCategory) => {
    if (cat.builtIn) return;
    onUpdateCategories(categories.filter((c) => c.id !== cat.id));
    onUpdateCards(cards.filter((c) => c.categoryId !== cat.id));
    setActiveCategoryId(sortedCategories[0]?.id || 'phrases');
    flash(`Deleted category "${cat.label}"`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = parseBackupFile(text);
      onRestoreBackup(payload);
      flash(`Restored ${payload.cards.length} words and phrases.`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div>
      <div className="no-print space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Personalize Vocabulary</h1>
          <p className="mt-1 text-base text-[var(--cv-ink-muted)]">
            Customize words, spoken phrases, photos, and categories. Changes save locally for offline use.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {settings.caregiverPinEnabled && onLockCaregiver && (
            <button
              type="button"
              onClick={onLockCaregiver}
              className="cv-btn-secondary min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              Lock Caregiver Area
            </button>
          )}
          <button
            type="button"
            onClick={openAddCard}
            className="cv-btn-primary min-h-[46px] px-5 py-2.5 rounded-xl text-sm sm:text-base font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Word or Phrase
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl px-4 py-3 text-sm font-medium bg-[var(--cv-accent-soft)] text-[var(--cv-ink)] border border-[var(--cv-border-strong)]"
        >
          {statusMessage}
        </div>
      )}

      {/* Categories & Word List */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        <aside className="space-y-4">
          <div className="cv-surface rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-[var(--cv-ink-muted)] px-2 mb-2">
              Categories
            </h2>
            <div className="space-y-1">
              {sortedCategories.map((cat) => {
                const count = cards.filter((c) => c.categoryId === cat.id).length;
                const active = cat.id === activeCategoryId;
                return (
                  <div key={cat.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveCategoryId(cat.id)}
                      className={`flex-1 min-h-[46px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-sm sm:text-base font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)]'
                          : 'hover:bg-[var(--cv-surface-muted)] text-[var(--cv-ink)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <SymbolIcon name={cat.icon} className="w-4 h-4 shrink-0" />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span
                        className={`font-mono-tabular text-xs shrink-0 ${
                          active ? 'opacity-90' : 'text-[var(--cv-ink-muted)]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                    {!cat.builtIn && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-danger-soft)] hover:text-[var(--cv-danger)] cursor-pointer"
                        aria-label={`Delete category ${cat.label}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddCategory} className="mt-4 pt-4 border-t border-[var(--cv-border)] space-y-2.5">
              <label htmlFor="new-cat-name" className="block text-xs font-medium text-[var(--cv-ink-muted)]">
                Create new category
              </label>
              <input
                id="new-cat-name"
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Morning Routine"
                className="cv-surface w-full min-h-[44px] px-3 rounded-lg text-sm"
              />
              <div className="flex items-center gap-2">
                <select
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value as CategoryColorRole)}
                  className="cv-surface flex-1 min-h-[42px] px-2.5 rounded-lg text-sm"
                  aria-label="Category color group"
                >
                  {COLOR_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {CATEGORY_COLOR_META[role].label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="cv-btn-secondary min-h-[42px] px-4 rounded-lg text-sm font-medium cursor-pointer shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          </div>
        </aside>

        <section className="cv-surface rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--cv-border)]">
            <h2 className="text-lg font-semibold">
              {sortedCategories.find((c) => c.id === activeCategoryId)?.label || 'Cards'}
              <span className="ml-2 text-sm font-normal text-[var(--cv-ink-muted)] font-mono-tabular">
                {categoryCards.length} items
              </span>
            </h2>
            <button
              type="button"
              onClick={openAddCard}
              className="cv-btn-secondary min-h-[42px] px-3.5 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add here
            </button>
          </div>

          {categoryCards.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--cv-ink-muted)]">
              No words or phrases in this category yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--cv-border)]">
              {categoryCards.map((card, idx) => (
                <li
                  key={card.id}
                  className={`py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                    card.hidden ? 'opacity-55' : ''
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {sanitizeImageDataUrl(card.imageDataUrl) ? (
                      <img
                        src={sanitizeImageDataUrl(card.imageDataUrl)}
                        alt={card.label}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover object-top shrink-0 border border-[var(--cv-border)]"
                      />
                    ) : AAC_PICTOGRAM_IDS.has(card.id) ? (
                      <div
                        className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 border ${
                          card.id === 'ph-4' || card.id === 'ph-5' || card.id === 'c-5' || card.id === 'c-6'
                            ? 'bg-[#FFF078] border-[#E5CF3A]'
                            : 'bg-[#C9E7FF] border-[#92C5F2]'
                        }`}
                      >
                        <AACPictogram id={card.id} className="w-9 h-9" />
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[var(--cv-surface-muted)] flex items-center justify-center shrink-0">
                        <SymbolIcon name={card.icon} className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-base font-semibold truncate">
                        {card.label}
                        {card.hidden && (
                          <span className="ml-2 text-xs font-normal text-[var(--cv-ink-muted)]">
                            Hidden
                          </span>
                        )}
                      </p>
                      {getCardText(card, 'bilingual').secondary && (
                        <p className="font-telugu text-sm text-[var(--cv-accent)] truncate">
                          {getCardText(card, 'bilingual').secondary}
                        </p>
                      )}
                      <p className="text-sm text-[var(--cv-ink-muted)] truncate">
                        Speaks: “{card.spokenText}”
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveCard(card, -1)}
                      disabled={idx === 0}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] disabled:opacity-30 cursor-pointer"
                      aria-label={`Move ${card.label} up`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveCard(card, 1)}
                      disabled={idx === categoryCards.length - 1}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] disabled:opacity-30 cursor-pointer"
                      aria-label={`Move ${card.label} down`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleHide(card)}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                      aria-label={card.hidden ? `Show ${card.label}` : `Hide ${card.label}`}
                      title={card.hidden ? 'Show on board' : 'Hide from board'}
                    >
                      {card.hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCard(card)}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                      aria-label={`Edit ${card.label}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCard(card.id, card.label)}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-danger-soft)] hover:text-[var(--cv-danger)] cursor-pointer"
                      aria-label={`Delete ${card.label}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Emergency Contact & Backup Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="cv-surface rounded-2xl p-6 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Help Call Contacts (Minimum 2)</h2>
              <span
                className={`text-xs font-semibold font-mono-tabular ${
                  savedContacts.length >= 2
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {savedContacts.length >= 2
                  ? `${savedContacts.length} ready`
                  : `${savedContacts.length} / 2 minimum`}
              </span>
            </div>
            <p className="text-sm text-[var(--cv-ink-muted)] mt-1">
              Add at least <strong>2 trusted mobile numbers</strong> (and more anytime). Clicking <strong>Help Call</strong> alerts all saved numbers together and stops other alerts as soon as the first responder picks up.
            </p>
          </div>

          <div>
            <label htmlFor="em-msg" className="block text-sm font-medium mb-1">
              Urgent spoken message
            </label>
            <textarea
              id="em-msg"
              rows={2}
              value={settings.emergencyMessage}
              onChange={(e) => onUpdateSettings({ emergencyMessage: e.target.value })}
              className="cv-surface w-full px-3.5 py-2.5 rounded-xl text-sm"
            />
          </div>

          {/* Add / Edit Contact Form */}
          <form onSubmit={handleSaveContact} className="space-y-3 pt-2 border-t border-[var(--cv-border)]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="em-name" className="block text-sm font-medium mb-1">
                  Contact name
                </label>
                <input
                  id="em-name"
                  type="text"
                  value={contactName}
                  onChange={(e) => {
                    setContactName(e.target.value);
                    if (contactError) setContactError('');
                  }}
                  placeholder="e.g. Lakshmi, Dr. Rao"
                  className="cv-surface w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                />
              </div>
              <div>
                <label htmlFor="em-phone" className="block text-sm font-medium mb-1">
                  Phone number
                </label>
                <input
                  id="em-phone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => {
                    setContactPhone(e.target.value);
                    if (contactError) setContactError('');
                  }}
                  placeholder="+91 98765 43210"
                  className="cv-surface w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[160px]">
                <label htmlFor="em-relation" className="block text-sm font-medium mb-1">
                  Role / relationship (optional)
                </label>
                <input
                  id="em-relation"
                  type="text"
                  value={contactRelation}
                  onChange={(e) => setContactRelation(e.target.value)}
                  placeholder="e.g. Mother, Caregiver, Doctor"
                  className="cv-surface w-full min-h-[44px] px-3.5 rounded-xl text-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                {editingContactId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingContactId(null);
                      setContactName('');
                      setContactPhone('');
                      setContactRelation('');
                      setContactError('');
                    }}
                    className="cv-btn-secondary min-h-[44px] px-4 rounded-xl text-sm font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="cv-btn-primary min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  {editingContactId ? 'Update Contact' : 'Add Contact'}
                </button>
              </div>
            </div>

            {contactError && (
              <p role="alert" className="text-sm text-[var(--cv-danger)]">
                {contactError}
              </p>
            )}
          </form>

          {/* Stored Contacts List */}
          <div className="space-y-2 pt-2 border-t border-[var(--cv-border)]">
            <p className="text-xs font-semibold text-[var(--cv-ink-muted)]">
              Saved contacts ({savedContacts.length})
            </p>
            {savedContacts.length < 2 && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Add {2 - savedContacts.length} more contact{2 - savedContacts.length === 1 ? '' : 's'} to meet the minimum of 2 Help Call numbers.
              </p>
            )}
            {savedContacts.length === 0 ? (
              <p className="text-sm text-[var(--cv-ink-muted)] py-2">
                No contacts saved yet. Add <strong>Help Call 1</strong> and <strong>Help Call 2</strong> above.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--cv-border)]">
                {savedContacts.map((contact, idx) => (
                  <li
                    key={contact.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--cv-ink-muted)]">
                        Help Call {idx + 1}
                        {contact.isPrimary && (
                          <span className="ml-2 text-[var(--cv-accent)]">Primary</span>
                        )}
                      </p>
                      <p className="text-sm font-semibold truncate">
                        {contact.name}
                        {contact.relation && (
                          <span className="font-normal text-[var(--cv-ink-muted)]">
                            {' · '}
                            {contact.relation}
                          </span>
                        )}
                      </p>
                      <p className="text-xs font-mono-tabular text-[var(--cv-ink-muted)] mt-0.5">
                        {contact.phone}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5 sm:gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveContact(idx, -1)}
                        disabled={idx === 0}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] disabled:opacity-30 cursor-pointer"
                        aria-label={`Move ${contact.name} up`}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveContact(idx, 1)}
                        disabled={idx === savedContacts.length - 1}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] disabled:opacity-30 cursor-pointer"
                        aria-label={`Move ${contact.name} down`}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      {!contact.isPrimary && (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryContact(contact.id)}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer text-[var(--cv-ink-muted)]"
                          title="Set as primary contact"
                          aria-label={`Set ${contact.name} as primary contact`}
                        >
                          <Star className="w-4 h-4" />
                        </button>
                      )}
                      {sanitizePhoneHref(contact.phone) && (
                        <a
                          href={sanitizePhoneHref(contact.phone)}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-accent-soft)] hover:text-[var(--cv-accent)] cursor-pointer"
                          title={`Call ${contact.name}`}
                          aria-label={`Call ${contact.name}`}
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                      )}
                      {sanitizeSmsHref(contact.phone, settings.emergencyMessage) && (
                        <a
                          href={sanitizeSmsHref(contact.phone, settings.emergencyMessage)}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-accent-soft)] hover:text-[var(--cv-accent)] cursor-pointer"
                          title={`SMS ${contact.name}`}
                          aria-label={`SMS ${contact.name}`}
                        >
                          <MessageSquare className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleEditContact(contact)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                        aria-label={`Edit ${contact.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(contact.id)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg hover:bg-[var(--cv-danger-soft)] hover:text-[var(--cv-danger)] cursor-pointer"
                        aria-label={`Delete ${contact.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="cv-surface rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold">Portable Backup & Low-Tech Print Card</h2>
          <p className="text-sm text-[var(--cv-ink-muted)]">
            Save your personalized vocabulary to a file to share across devices, or print a paper communication board for zero-battery backup. Caregiver PINs are never included in exported files.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => createBackupFile(categories, cards, settings)}
              className="cv-btn-primary min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Export Backup
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cv-btn-secondary min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              Import Backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => window.print()}
              className="cv-btn-secondary min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print Paper Board
            </button>
          </div>

          <div className="pt-4 border-t border-[var(--cv-border)] flex flex-wrap items-center justify-between gap-3">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-sm text-[var(--cv-danger)] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset to starter vocabulary
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-[var(--cv-danger)] font-medium">
                  Replace all custom words?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCategories(DEFAULT_CATEGORIES);
                    onUpdateCards(DEFAULT_CARDS);
                    setConfirmReset(false);
                    flash('Starter vocabulary restored.');
                  }}
                  className="cv-btn-danger min-h-[40px] px-3.5 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="cv-btn-secondary min-h-[40px] px-3.5 rounded-lg text-sm cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Add / Edit Card Modal */}
      {editingCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-card-title"
        >
          <form
            onSubmit={handleSaveCard}
            className="cv-surface w-full max-w-lg rounded-2xl p-6 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="edit-card-title" className="text-xl font-bold">
                {isNewCard ? 'Add Word or Phrase' : 'Edit Word or Phrase'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl hover:bg-[var(--cv-surface-muted)] cursor-pointer"
                aria-label="Close editor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="card-label" className="block text-sm font-medium mb-1">
                Tile label
              </label>
              <input
                id="card-label"
                type="text"
                required
                value={editingCard.label}
                onChange={(e) => setEditingCard({ ...editingCard, label: e.target.value })}
                placeholder="e.g. Warm tea"
                className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-base"
              />
            </div>

            <div>
              <label htmlFor="card-spoken" className="block text-sm font-medium mb-1">
                Full phrase spoken aloud (English)
              </label>
              <input
                id="card-spoken"
                type="text"
                value={editingCard.spokenText}
                onChange={(e) => setEditingCard({ ...editingCard, spokenText: e.target.value })}
                placeholder="Leave blank to speak the tile label"
                className="cv-surface w-full min-h-[48px] px-3.5 rounded-xl text-base"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="card-label-te" className="block text-sm font-medium mb-1">
                  Telugu label (optional)
                </label>
                <input
                  id="card-label-te"
                  type="text"
                  value={editingCard.labelTe || ''}
                  onChange={(e) => setEditingCard({ ...editingCard, labelTe: e.target.value })}
                  placeholder="ఉదా. వేడి టీ"
                  className="cv-surface font-telugu w-full min-h-[48px] px-3.5 rounded-xl text-base"
                />
              </div>
              <div>
                <label htmlFor="card-spoken-te" className="block text-sm font-medium mb-1">
                  Telugu spoken text (optional)
                </label>
                <input
                  id="card-spoken-te"
                  type="text"
                  value={editingCard.spokenTextTe || ''}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, spokenTextTe: e.target.value })
                  }
                  placeholder="ఉదా. నాకు వేడి టీ కావాలి"
                  className="cv-surface font-telugu w-full min-h-[48px] px-3.5 rounded-xl text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="card-cat" className="block text-sm font-medium mb-1">
                  Category
                </label>
                <select
                  id="card-cat"
                  value={editingCard.categoryId}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, categoryId: e.target.value })
                  }
                  className="cv-surface w-full min-h-[46px] px-3 rounded-xl text-sm"
                >
                  {sortedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="card-color" className="block text-sm font-medium mb-1">
                  Color group
                </label>
                <select
                  id="card-color"
                  value={editingCard.colorRole}
                  onChange={(e) =>
                    setEditingCard({
                      ...editingCard,
                      colorRole: e.target.value as CategoryColorRole,
                    })
                  }
                  className="cv-surface w-full min-h-[46px] px-3 rounded-xl text-sm"
                >
                  {COLOR_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {CATEGORY_COLOR_META[role].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Real Photo Upload */}
            <div className="pt-1">
              <p className="text-sm font-medium mb-2">Photo (optional)</p>
              <div className="flex items-center gap-3">
                {sanitizeImageDataUrl(editingCard.imageDataUrl) && (
                  <img
                    src={sanitizeImageDataUrl(editingCard.imageDataUrl)}
                    alt="Uploaded preview"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover object-top border border-[var(--cv-border)]"
                  />
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="cv-btn-secondary min-h-[44px] px-4 rounded-xl text-sm font-medium cursor-pointer"
                >
                  {editingCard.imageDataUrl ? 'Replace Photo' : 'Upload Photo'}
                </button>
                {editingCard.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setEditingCard({ ...editingCard, imageDataUrl: undefined })}
                    className="text-sm text-[var(--cv-danger)] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>
              <p className="mt-1.5 text-xs text-[var(--cv-ink-muted)]">
                Photos are resized and saved strictly on this device.
              </p>
            </div>

            {/* Symbol Picker */}
            <div>
              <p className="text-sm font-medium mb-2">Symbol icon</p>
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-40 overflow-y-auto scrollbar-thin p-1">
                {ICON_OPTIONS.map((opt) => {
                  const selected = editingCard.icon === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setEditingCard({ ...editingCard, icon: opt.key })}
                      className={`min-h-[44px] rounded-lg flex items-center justify-center cursor-pointer border ${
                        selected
                          ? 'bg-[var(--cv-accent)] text-[var(--cv-accent-ink)] border-[var(--cv-accent)]'
                          : 'bg-[var(--cv-surface-muted)] border-transparent hover:border-[var(--cv-border-strong)]'
                      }`}
                      title={opt.label}
                      aria-label={opt.label}
                    >
                      <SymbolIcon name={opt.key} className="w-5 h-5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editingCard.pinned}
                  onChange={(e) => setEditingCard({ ...editingCard, pinned: e.target.checked })}
                  className="w-4 h-4 accent-[var(--cv-accent)]"
                />
                Pin in Type mode suggestions
              </label>
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!editingCard.isEmergency}
                  onChange={(e) =>
                    setEditingCard({ ...editingCard, isEmergency: e.target.checked })
                  }
                  className="w-4 h-4 accent-[var(--cv-danger)]"
                />
                Mark as urgent alert
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[var(--cv-border)]">
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="cv-btn-secondary min-h-[46px] px-5 rounded-xl font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cv-btn-primary min-h-[46px] px-6 rounded-xl font-semibold cursor-pointer"
              >
                Save Card
              </button>
            </div>
          </form>
        </div>
      )}
      </div>

      {/* Printable Low-Tech Communication Board (visible only during Print) */}
      <div className="hidden print-only space-y-6">
        <div className="border-b-2 border-black pb-3">
          <h1 className="text-2xl font-bold text-black">
            {settings.userDisplayName ? `${settings.userDisplayName} — ` : ''}ClearVoice Communication Board
          </h1>
          <p className="text-sm text-gray-700 mt-1">
            Point to a symbol or phrase to communicate.
            {savedContacts.length > 0
              ? ` Contacts: ${savedContacts
                  .map((c) => `${c.name}${c.relation ? ` (${c.relation})` : ''} ${c.phone}`)
                  .join(' · ')}`
              : ''}
          </p>
        </div>
        {sortedCategories.map((cat) => {
          const items = cards.filter((c) => !c.hidden && c.categoryId === cat.id);
          if (!items.length) return null;
          return (
            <div key={cat.id} className="break-inside-avoid">
              <h2 className="text-lg font-bold text-black mb-2">
                {getCategoryLabel(cat, settings.appLanguage || 'bilingual')}
              </h2>
              <div className="grid grid-cols-4 gap-2">
                {items.map((item) => {
                  const text = getCardText(item, settings.appLanguage || 'bilingual');
                  return (
                    <div
                      key={item.id}
                      className="border border-black rounded-lg p-3 text-center flex flex-col items-center justify-center min-h-[82px]"
                    >
                      <SymbolIcon name={item.icon} className="w-6 h-6 text-black mb-1" />
                      <span className="text-sm font-semibold text-black leading-tight">
                        {text.primary}
                      </span>
                      {text.secondary && (
                        <span className="font-telugu text-xs text-gray-800 leading-tight mt-0.5">
                          {text.secondary}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
