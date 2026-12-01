import React, { useState } from 'react';
import { produce } from 'immer';
import { findByMetadataName } from 'src/__mocks__/integration/api';
import { RouterProvider } from 'src/__mocks__/integration/react-router';
import recordedNncps from 'src/__mocks__/integration/recordings/nncps.json' with { type: 'json' };

import { describe, expect, it } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PolicyForm from './PolicyForm';

const BASE_POLICY = JSON.parse(
  JSON.stringify(findByMetadataName(recordedNncps.items, 'pw-int-fixture')),
) as V1NodeNetworkConfigurationPolicy;

const Harness = ({ createForm = false }: { createForm?: boolean }) => {
  const [policy, setPolicy] = useState<V1NodeNetworkConfigurationPolicy>(BASE_POLICY);
  const update = (recipe: Parameters<typeof produce>[1]) =>
    setPolicy((current) => produce(current, recipe));

  return (
    <RouterProvider>
      <PolicyForm createForm={createForm} formId="test-form" policy={policy} setPolicy={update} />
    </RouterProvider>
  );
};

describe('PolicyForm over the recorded policy', () => {
  it('keeps the typed description in the description field', async () => {
    render(<Harness />);

    const description = document.querySelector<HTMLInputElement>('#policy-description');
    await userEvent.clear(description);
    await userEvent.type(description, 'uplinks for the lab');

    expect(description).toHaveValue('uplinks for the lab');
  });

  it('shows a new linux bridge row when adding another interface', async () => {
    render(<Harness />);
    const initialCount = BASE_POLICY.spec.desiredState.interfaces.length;

    await userEvent.click(
      await screen.findByRole('button', { name: /Add another interface to the policy/ }),
    );

    expect(await screen.findByText(`Linux bridge interface-${initialCount}`)).toBeInTheDocument();
  });

  it('clears the apply-selector checkbox when the user deselects it', async () => {
    render(<Harness createForm />);

    const checkbox = document.querySelector<HTMLInputElement>('#apply-nncp-selector');
    expect(checkbox).toBeChecked();

    await userEvent.click(checkbox);

    expect(checkbox).not.toBeChecked();
  });
});
