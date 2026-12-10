/**
 * English UI strings (TODO_V3 #V3-1). Split into one file per namespace so an
 * area can be edited without holding the whole bundle open. The same keys
 * exist in the Japanese bundle; API error codes (uppercase) map 1:1 to the
 * backend's `API_ERROR_MESSAGES` catalog so localized server messages
 * round-trip through `t()`.
 */
import common from './common';
import shell from './shell';
import header from './header';
import login from './login';
import status from './status';
import priority from './priority';
import category from './category';
import queue from './queue';
import analytics from './analytics';
import store from './store';
import inline from './inline';
import email from './email';
import settings from './settings';
import macros from './macros';
import profile from './profile';
import users from './users';
import kanban from './kanban';
import conversation from './conversation';
import ticket from './ticket';
import createTicket from './createTicket';
import apiErrors from './apiErrors';
import search from './search';
import notifications from './notifications';

export const en = {
  common,
  shell,
  header,
  login,
  status,
  priority,
  category,
  queue,
  analytics,
  store,
  inline,
  email,
  settings,
  macros,
  profile,
  users,
  kanban,
  conversation,
  ticket,
  createTicket,
  apiErrors,
  search,
  notifications,
} as const;

/**
 * Structural type: keeps the key set of the English bundle while widening
 * literal values so translated strings are assignable.
 *
 * Applied in `ja/index.ts` as an annotation, where it catches a **missing**
 * key. It does not catch an **extra** one — excess-property checking only
 * applies to fresh object literals — so `test/i18n/i18n.spec.ts`, which
 * compares the bundles' key sets at runtime, remains the guard that covers
 * both directions.
 */
export type TranslationResources = {
  [K in keyof typeof en]: { [J in keyof (typeof en)[K]]: string };
};
