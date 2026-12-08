import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { formatMessage, resolveLocale, type ApiErrorCode } from './api-messages';

/**
 * Request-scoped locale propagation (TODO_V3 #V3-1).
 * The GraphQL middleware (see app setup) runs each operation inside this
 * store so services can throw already-localized messages without knowing
 * anything about HTTP. Outside a request the default locale ('en') applies.
 */
interface ApiRequestContext {
  locale: 'en' | 'ja';
}

const requestContext = new AsyncLocalStorage<ApiRequestContext>();

export function runWithLocale<T>(acceptLanguage: string | undefined, fn: () => T): T {
  return requestContext.run({ locale: resolveLocale(acceptLanguage) }, fn);
}

function currentLocale(): 'en' | 'ja' {
  return requestContext.getStore()?.locale ?? 'en';
}

/** Throw an HttpException whose message is localized for the current request. */
export function localizedException(
  code: ApiErrorCode,
  status: number,
  params?: Record<string, string | number>,
): never {
  throw new HttpException(
    formatMessage(code, currentLocale(), params),
    status,
  );
}

export function localizedBadRequest(code: ApiErrorCode, params?: Record<string, string | number>): never {
  throw new BadRequestException(formatMessage(code, currentLocale(), params));
}

export function localizedUnauthorized(code: ApiErrorCode, params?: Record<string, string | number>): never {
  throw new UnauthorizedException(formatMessage(code, currentLocale(), params));
}

export function localizedForbidden(code: ApiErrorCode, params?: Record<string, string | number>): never {
  throw new ForbiddenException(formatMessage(code, currentLocale(), params));
}

export function localizedNotFound(code: ApiErrorCode, params?: Record<string, string | number>): never {
  throw new NotFoundException(formatMessage(code, currentLocale(), params));
}

export function localizedConflict(code: ApiErrorCode, params?: Record<string, string | number>): never {
  throw new ConflictException(formatMessage(code, currentLocale(), params));
}

export { BadRequestException, ConflictException, ForbiddenException, NotFoundException, UnauthorizedException };