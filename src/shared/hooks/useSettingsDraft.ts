import { useEffect, useState } from 'react';
import type { SystemSettings } from '@/domain/types';
import { useSettings } from '@/services/database/hooks';

/**
 * Rascunho local de uma seção das configurações (machine | financial),
 * com detecção de alterações não salvas.
 */
export function useSettingsDraft<K extends 'machine' | 'financial'>(section: K) {
  const settings = useSettings();
  const [draft, setDraft] = useState<SystemSettings[K] | null>(null);

  useEffect(() => {
    if (settings && draft === null) setDraft(settings[section]);
  }, [settings, draft, section]);

  const saved = settings?.[section] ?? null;
  const dirty = Boolean(draft && saved && JSON.stringify(draft) !== JSON.stringify(saved));

  const update = (patch: Partial<SystemSettings[K]>) =>
    setDraft((d) => (d ? ({ ...d, ...patch } as SystemSettings[K]) : d));

  return { settings, draft, setDraft, update, dirty, saved };
}
