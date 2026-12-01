/* Guards the harness's translation setup. A missing key is echoed back and then
 * interpolated, so `t('{{count}} annotation', { count: 2 })` renders "2 annotation"
 * with or without a catalog. The plural variants are what a key echo cannot
 * produce: `_one` resolves only from the bundle. */
import React from 'react';
import { Trans } from 'react-i18next';
import i18next from 'i18next';

import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';

const namespace = 'plugin__nmstate-console-plugin';

describe('english catalog', () => {
  test('catalog text resolves instead of the key', () => {
    expect(i18next.hasResourceBundle('en', namespace)).toBe(true);
    expect(i18next.t('{{count}} available enactments', { count: 1 })).toBe('1 available enactment');
  });

  test('Trans renders catalog text instead of the key', () => {
    render(<Trans i18nKey="Policy details" />);

    expect(screen.getByText('Policy details')).toBeVisible();
  });
});
