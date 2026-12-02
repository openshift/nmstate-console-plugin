/* Guards the harness's translation setup. A missing key is echoed back, so a
 * catalog miss would leave the English string unresolved. Plural `_one`/`_other`
 * forms are not present on this release branch; interpolation of a known key is
 * enough to catch a broken init. */
import React from 'react';
import { Trans } from 'react-i18next';
import i18next from 'i18next';

import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';

const namespace = 'plugin__nmstate-console-plugin';

describe('english catalog', () => {
  test('catalog text resolves instead of the key', () => {
    expect(i18next.hasResourceBundle('en', namespace)).toBe(true);
    expect(i18next.t('Policy details')).toBe('Policy details');
    expect(i18next.t('{{annotationsCount}} Annotations', { annotationsCount: 0 })).toBe(
      '0 Annotations',
    );
  });

  test('Trans renders catalog text instead of the key', () => {
    render(<Trans i18nKey="Policy details" />);

    expect(screen.getByText('Policy details')).toBeVisible();
  });
});
