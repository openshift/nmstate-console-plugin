import React, { useState } from 'react';
import { produce } from 'immer';
import { consoleApiPath, mockList } from 'src/__mocks__/integration/api';
import recordedNns from 'src/__mocks__/integration/recordings/nns.json' with { type: 'json' };
import recordedNodes from 'src/__mocks__/integration/recordings/nodes.json' with { type: 'json' };
import recordedUplinkPolicy from 'src/__mocks__/integration/recordings/policy-uplink.json' with { type: 'json' };

import { describe, expect, it } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import UplinkConnectionStep from './UplinkConnectionStep';

const NODES = consoleApiPath('', 'v1', 'nodes');
const NNS = consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkstates');

const BREX_POLICY = recordedUplinkPolicy as unknown as V1NodeNetworkConfigurationPolicy;

const Harness = () => {
  const [policy, setPolicy] = useState<V1NodeNetworkConfigurationPolicy>(BREX_POLICY);
  const update = (recipe: Parameters<typeof produce>[1]) =>
    setPolicy((current) => produce(current, recipe));

  return <UplinkConnectionStep policy={policy} setPolicy={update} />;
};

const mockCluster = () => {
  mockList(NODES, recordedNodes.items);
  mockList(NNS, recordedNns.items);
};

describe('UplinkConnectionStep', () => {
  it('starts on the default node network for a br-ex policy', async () => {
    mockCluster();
    render(<Harness />);

    expect(await screen.findByRole('radio', { name: /Default node network/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'No physical uplink' })).not.toBeInTheDocument();
  });

  it('shows a generated bonding name when bonding is selected', async () => {
    mockCluster();
    render(<Harness />);

    await userEvent.click(await screen.findByRole('radio', { name: /Bonding interface/ }));

    const bondingName = await waitFor(() => {
      const input = document.querySelector<HTMLInputElement>('#bonding-name');
      if (!input) {
        throw new Error('The bonding name field did not render');
      }
      return input;
    });
    expect(bondingName.value).toMatch(/^bond-/);
  });

  it('selects a single interface and hides the bonding name field', async () => {
    mockCluster();
    render(<Harness />);

    const singleInterface = await screen.findByRole('radio', { name: /A single interface/ });
    await userEvent.click(singleInterface);

    expect(singleInterface).toBeChecked();
    expect(document.querySelector('#bonding-name')).not.toBeInTheDocument();
  });
});
