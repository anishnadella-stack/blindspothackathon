import { takePendingPayload } from '../api';
import type { LetterKind } from './model';

export function consumeLetterIntent(): LetterKind | null {
  return takePendingPayload('letters') as LetterKind | null;
}
