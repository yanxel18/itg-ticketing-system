/**
 * Japanese UI strings (TODO_V3 #V3-1). Split into one file per namespace to
 * mirror the English bundle. The key set must match exactly: this module is
 * typed against it, and `test/i18n/i18n.spec.ts` asserts it at runtime.
 */
import type { TranslationResources } from '../en';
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

const bundle = {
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
 * Annotated so a *missing* key is a compile error.
 *
 * It does NOT catch an *extra* key: TypeScript's excess-property check only
 * applies to fresh object literals, and `bundle` is a variable by this point.
 * Verified — an added key compiled clean here and was caught only by
 * `test/i18n/i18n.spec.ts`, which compares the two bundles' key sets at
 * runtime. That test is the real guard; this annotation is partial.
 *
 * The type had been exported but never applied, so "the same keys exist in
 * ja.ts" was previously backed by the runtime test alone.
 */
export const ja: TranslationResources = bundle;
