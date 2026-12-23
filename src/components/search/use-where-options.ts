'use client';

import { useMemo } from 'react';
import type { AreaInfo } from '@/lib/destinations';
import { whereOptions, type WhereOption } from '@/lib/search-options';
import { useLiveHomes } from '@/lib/use-homes';

/** What both searches on the homepage suggest: as built, then from the live homes list. */
export type WhereSource = { options: WhereOption[]; areas: AreaInfo[]; asOf: string };

export function useWhereOptions({ options, areas, asOf }: WhereSource): WhereOption[] {
  const live = useLiveHomes(asOf);
  return useMemo(() => (live ? whereOptions(areas, live) : options), [live, areas, options]);
}
