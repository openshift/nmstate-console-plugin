/* eslint-disable no-console -- this file replaces the console methods so test
 * output can be asserted instead of printed (jest hides it in CI). */
import { afterAll, afterEach, beforeAll, expect } from '@jest/globals';
import { cleanup } from '@testing-library/react';

import '@testing-library/jest-dom/jest-globals';

import { server, unhandledRequests } from './server';

/* Console output is captured and asserted instead of printed: jest's reporter
 * only shows per-test console output in verbose mode, which CI does not use, so
 * a new React or PatternFly warning would otherwise be invisible there. Capturing
 * at module scope also catches warnings emitted while a test file is imported. */
const consoleEvents: string[] = [];
const originalConsole = { error: console.error, warn: console.warn };

const recordConsole =
  (level: 'error' | 'warn') =>
  (...args: unknown[]): void => {
    consoleEvents.push(
      `${level}: ${args.map((arg) => (typeof arg === 'string' ? arg : String(arg))).join(' ')}`,
    );
  };

console.error = recordConsole('error');
console.warn = recordConsole('warn');

beforeAll(() => {
  /* An unhandled frame is recorded with the same `METHOD URL` label the tests
   * key their handlers by, and then thrown, which errors the request: recording
   * alone would leave msw to pass it through to the real network. msw 3's
   * `defaults.error()` only prints, so the callback throws instead. */
  server.listen({
    onUnhandledFrame: ({ frame }) => {
      const { request } = frame.data as { request: Request };
      const label = `${request.method} ${request.url}`;

      unhandledRequests.push(label);

      throw new Error(`unhandled request: ${label}`);
    },
  });
});

afterAll(() => {
  server.close();
  console.error = originalConsole.error;
  console.warn = originalConsole.warn;
});

afterEach(() => {
  cleanup();

  const unexpectedRequests = unhandledRequests.splice(0);
  const unexpectedConsole = consoleEvents.splice(0);

  server.resetHandlers();
  server.events.removeAllListeners();

  expect(unexpectedConsole).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
});
