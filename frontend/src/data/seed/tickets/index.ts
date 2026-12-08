import type { EnterpriseTicket } from '../../../types/ticketing';
import { TICKETS_1 } from './part1';
import { TICKETS_2 } from './part2';
import { TICKETS_3 } from './part3';
import { TICKETS_4 } from './part4';
import { TICKETS_5 } from './part5';

/**
 * The seeded ticket set, grouped two tickets per module so no single file
 * grows past a readable size. Concatenation order is the original
 * newest-first ordering of `SEED_TICKETS`.
 */
export const SEED_TICKETS: EnterpriseTicket[] = [
  ...TICKETS_1,
  ...TICKETS_2,
  ...TICKETS_3,
  ...TICKETS_4,
  ...TICKETS_5,
];
