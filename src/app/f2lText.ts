import { F2L_GROUP_LABELS } from '../core/algorithms';
import { PAIR_NAMES, type CaseStatus, type StuckStatus } from '../core/f2l';
import { uncapitalize } from './words';

/** How the screen says a pair's case, and where a stuck pair's pieces are. */

export const caseName = ({ f2lCase }: CaseStatus) => `Case ${f2lCase.number}`;

/** "Case 1, basic insert" */
export const caseAbout = (status: CaseStatus) =>
  `${caseName(status)}, ${uncapitalize(F2L_GROUP_LABELS[status.f2lCase.group])}`;

const slot = (pair: number) => `the ${PAIR_NAMES[pair]} slot`;

/** "edge in the green-orange slot", for the Other pairs line. */
export function stuckShort({ corner, edge }: StuckStatus): string {
  if (corner === null) return `edge in ${slot(edge!)}`;
  if (edge === null) return `corner in ${slot(corner)}`;
  if (corner === edge) return `corner and edge in ${slot(corner)}`;
  return `corner in ${slot(corner)}, edge in ${slot(edge)}`;
}

/** "the edge is in the blue-orange slot", or with "was" for the review. */
export function stuckWhere({ corner, edge }: StuckStatus, tense: 'now' | 'past'): string {
  const [is, are] = tense === 'now' ? ['is', 'are'] : ['was', 'were'];
  if (corner === null) return `the edge ${is} in ${slot(edge!)}`;
  if (edge === null) return `the corner ${is} in ${slot(corner)}`;
  if (corner === edge) return `the corner and edge ${are} in ${slot(corner)}`;
  return `the corner ${is} in ${slot(corner)} and the edge in ${slot(edge)}`;
}
