import type { UserNamedList } from '../types';

export type NamedListTranslator = (key: string) => string;

const DEFAULT_LIST_KEYS: Record<string, { name: string; description: string }> = {
  favorites: { name: 'default_list_favorites_name', description: 'default_list_favorites_desc' },
  want_to_watch: { name: 'default_list_want_name', description: 'default_list_want_desc' },
  seasonal: { name: 'default_list_seasonal_name', description: 'default_list_seasonal_desc' },
};

/** Varsayılan listeler dil anahtarlarıyla yerelleştirilir; kullanıcı listeleri kendi adını korur. */
export function namedListName(
  list: Pick<UserNamedList, 'id' | 'name' | 'nameKey'>,
  t: NamedListTranslator
): string {
  const key = list.nameKey ?? DEFAULT_LIST_KEYS[list.id]?.name;
  return key ? t(key) : list.name;
}

export function namedListDescription(
  list: Pick<UserNamedList, 'id' | 'description' | 'descriptionKey'>,
  t: NamedListTranslator
): string {
  const key = list.descriptionKey ?? DEFAULT_LIST_KEYS[list.id]?.description;
  return key ? t(key) : list.description ?? '';
}
