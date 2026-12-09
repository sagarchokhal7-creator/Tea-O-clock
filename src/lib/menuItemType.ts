import { MenuItem, MenuItemType } from '../types';

export interface MenuItemTypeOption {
  value: MenuItemType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  adminBadgeClass: string;
}

export const MENU_ITEM_TYPE_OPTIONS: MenuItemTypeOption[] = [
  {
    value: 'veg',
    label: 'Vegetarian (Veg)',
    shortLabel: 'Veg',
    badgeClass: 'bg-emerald-600 text-white',
    adminBadgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    value: 'non-veg',
    label: 'Non-Vegetarian (Non-Veg)',
    shortLabel: 'Non-Veg',
    badgeClass: 'bg-zinc-950/90 text-white',
    adminBadgeClass: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200',
  },
  {
    value: 'vegan',
    label: 'Vegan (Plant-Based)',
    shortLabel: 'Vegan',
    badgeClass: 'bg-teal-600 text-white',
    adminBadgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
  },
  {
    value: 'beverage',
    label: 'Tea / Coffee / Beverage',
    shortLabel: 'Beverage',
    badgeClass: 'bg-amber-600 text-white',
    adminBadgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    value: 'hookah',
    label: 'Hookah / Shisha',
    shortLabel: 'Hookah',
    badgeClass: 'bg-violet-600 text-white',
    adminBadgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  },
  {
    value: 'dessert',
    label: 'Dessert / Bakery',
    shortLabel: 'Dessert',
    badgeClass: 'bg-rose-600 text-white',
    adminBadgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  {
    value: 'other',
    label: 'Other / Custom Label',
    shortLabel: 'Special',
    badgeClass: 'bg-zinc-700 text-white',
    adminBadgeClass: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
  {
    value: 'none',
    label: 'No Type Tag (Hide Badge)',
    shortLabel: '',
    badgeClass: '',
    adminBadgeClass: 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400',
  },
];

export function resolveMenuItemType(
  item: Pick<MenuItem, 'isVeg' | 'itemType'>
): MenuItemType {
  if (item.itemType) return item.itemType;
  return item.isVeg ? 'veg' : 'non-veg';
}

export function getMenuItemBadge(
  item: Pick<MenuItem, 'isVeg' | 'itemType' | 'customTag'>
): {
  type: MenuItemType;
  label: string;
  shortLabel: string;
  badgeClass: string;
  adminBadgeClass: string;
} | null {
  const type = resolveMenuItemType(item);
  if (type === 'none') return null;

  const option =
    MENU_ITEM_TYPE_OPTIONS.find((opt) => opt.value === type) || MENU_ITEM_TYPE_OPTIONS[0];

  if (type === 'other') {
    const custom = item.customTag?.trim();
    return {
      type,
      label: custom || 'Special',
      shortLabel: custom || 'Special',
      badgeClass: option.badgeClass,
      adminBadgeClass: option.adminBadgeClass,
    };
  }

  return {
    type,
    label: type === 'veg' ? 'Vegetarian' : option.shortLabel,
    shortLabel: option.shortLabel,
    badgeClass: option.badgeClass,
    adminBadgeClass: option.adminBadgeClass,
  };
}
