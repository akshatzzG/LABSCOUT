import { useOutletContext } from 'react-router';

import type { Laboratory } from '@/shared/types/database';

export type LabConsoleContext = {
  laboratory: Laboratory;
  role: 'owner' | 'manager' | 'staff';
};

/**
 * Reads the laboratory and membership role from the console layout.
 *
 * Kept apart from the layout component so the layout file only exports a
 * component, which is what React Fast Refresh needs.
 */
export function useLabConsole(): LabConsoleContext {
  return useOutletContext<LabConsoleContext>();
}
