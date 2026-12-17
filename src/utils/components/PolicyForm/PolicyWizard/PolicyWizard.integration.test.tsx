import React, { useState } from 'react';
import { produce } from 'immer';
import { RouterProvider } from 'src/__mocks__/integration/react-router';
import recordedUplinkPolicy from 'src/__mocks__/integration/recordings/policy-uplink.json' with { type: 'json' };

import { describe, expect, it, jest } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PolicyWizard from './PolicyWizard';

const WIZARD_POLICY = recordedUplinkPolicy as unknown as V1NodeNetworkConfigurationPolicy;

const Harness = ({
  onSubmit,
  allowNetworkTypeSelection = true,
}: {
  onSubmit: () => void;
  allowNetworkTypeSelection?: boolean;
}) => {
  const [policy, setPolicy] = useState<V1NodeNetworkConfigurationPolicy>(WIZARD_POLICY);
  const [createAnother, setCreateAnother] = useState(false);
  const update = (recipe: Parameters<typeof produce>[1]) =>
    setPolicy((current) => produce(current, recipe));

  return (
    <RouterProvider>
      <PolicyWizard
        createAnotherPolicyState={[createAnother, setCreateAnother]}
        onClose={jest.fn()}
        onSubmit={onSubmit}
        policy={policy}
        setPolicy={update}
        allowNetworkTypeSelection={allowNetworkTypeSelection}
      />
    </RouterProvider>
  );
};

describe('PolicyWizard', () => {
  it('preserves the physical network name across network types and step navigation', async () => {
    render(<Harness onSubmit={jest.fn()} />);
    await userEvent.type(document.querySelector('#physical-network-name'), 'physnet-lab');
    await userEvent.click(screen.getByRole('radio', { name: 'Linux bridge' }));
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(document.querySelector('#physical-network-name')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Nodes configuration' });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    await userEvent.click(
      screen.getByRole('radio', { name: 'OVN-Kubernetes localnet (recommended)' }),
    );
    expect(document.querySelector('#physical-network-name')).toHaveValue('physnet-lab');
  });

  it('requires a valid Linux bridge name before review and creation', async () => {
    const onSubmit = jest.fn();
    render(<Harness onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Linux bridge' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Nodes configuration' });
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('radio', { name: 'No physical uplink' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    const bridgeName = document.querySelector<HTMLInputElement>('#bridge-name');
    for (const invalidName of ['', 'invalid/name', 'bridge-name-too-long']) {
      await userEvent.clear(bridgeName);
      if (invalidName) await userEvent.type(bridgeName, invalidName);
      expect(bridgeName).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Review and create' })).toBeDisabled();
      expect(onSubmit).not.toHaveBeenCalled();
    }
    await userEvent.clear(bridgeName);
    await userEvent.type(bridgeName, 'br-vms');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create network' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('keeps physical-network-specific creation on the localnet path', () => {
    render(<Harness onSubmit={jest.fn()} allowNetworkTypeSelection={false} />);
    expect(screen.queryByRole('radio', { name: 'Linux bridge' })).not.toBeInTheDocument();
    expect(document.querySelector('#physical-network-name')).toBeInTheDocument();
  });

  it('blocks the first step until the physical network name is set', async () => {
    render(<Harness onSubmit={jest.fn()} />);

    const nextButton = await screen.findByRole('button', { name: 'Next' });
    expect(nextButton).toBeDisabled();

    const physicalNetworkName = document.querySelector<HTMLInputElement>('#physical-network-name');
    await userEvent.clear(physicalNetworkName);
    await userEvent.type(physicalNetworkName, 'physnet-lab');

    await waitFor(() => expect(nextButton).not.toBeDisabled());
  });

  it('advances to the nodes configuration step', async () => {
    render(<Harness onSubmit={jest.fn()} />);

    const physicalNetworkName = await waitFor(() => {
      const input = document.querySelector<HTMLInputElement>('#physical-network-name');
      if (!input) {
        throw new Error('The physical network name field did not render');
      }
      return input;
    });
    await userEvent.clear(physicalNetworkName);
    await userEvent.type(physicalNetworkName, 'physnet-lab');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    const policyName = await waitFor(() => {
      const input = document.querySelector<HTMLInputElement>('#policy-name');
      if (!input) {
        throw new Error('The policy name field did not render');
      }
      return input;
    });
    expect(policyName).toHaveValue('pw-int-uplink');
  });

  it('blocks the uplink step until the selected single-interface uplink is valid', async () => {
    render(<Harness onSubmit={jest.fn()} />);

    const physicalNetworkName = await waitFor(() => {
      const input = document.querySelector<HTMLInputElement>('#physical-network-name');
      if (!input) {
        throw new Error('The physical network name field did not render');
      }
      return input;
    });
    await userEvent.clear(physicalNetworkName);
    await userEvent.type(physicalNetworkName, 'physnet-lab');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(document.querySelector('#policy-name')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await userEvent.click(await screen.findByRole('radio', { name: /A single interface/ }));

    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled());
  });
});
