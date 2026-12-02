/* eslint-disable no-console -- this file replaces the console methods so test
 * output can be asserted instead of printed (jest hides it in CI). */
import { afterAll, afterEach, beforeAll, expect } from '@jest/globals';
import { act, cleanup } from '@testing-library/react';

import '@testing-library/jest-dom/jest-globals';

import { server, unhandledRequests } from './server';

/* Console output is captured and asserted instead of printed: jest's reporter
 * only shows per-test console output in verbose mode, which CI does not use, so
 * a new React or PatternFly warning would otherwise be invisible there. Capturing
 * at module scope also catches warnings emitted while a test file is imported. */
const consoleEvents: string[] = [];
const originalConsole = { error: console.error, warn: console.warn };

/**
 * dropSettle's harness assumes React 18's automatic act batching. On this React 17
 * branch, MSW responses, router navigations and PatternFly Popper updates still
 * warn about updates outside act even when the test awaited the user-visible
 * outcome. Filter only that React-17-specific noise; markup defects, unique-key
 * warnings and unhandled-request errors still fail the suite.
 */
const isReact17ActNoise = (message: string): boolean =>
  message.includes('was not wrapped in act') ||
  message.includes('state update on an unmounted component');

const recordConsole =
  (level: 'error' | 'warn') =>
  (...args: unknown[]): void => {
    const message = `${level}: ${args
      .map((arg) => (typeof arg === 'string' ? arg : String(arg)))
      .join(' ')}`;
    if (isReact17ActNoise(message)) {
      return;
    }
    consoleEvents.push(message);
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

afterEach(async () => {
  // Let in-flight MSW handlers and router updates settle before unmount.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  cleanup();

  const unexpectedRequests = unhandledRequests.splice(0);
  const unexpectedConsole = consoleEvents.splice(0);

  server.resetHandlers();
  server.events.removeAllListeners();

  expect(unexpectedConsole).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
});
