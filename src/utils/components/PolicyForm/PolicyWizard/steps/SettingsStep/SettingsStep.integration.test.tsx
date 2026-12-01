import React, { useState } from 'react';
import { produce } from 'immer';
import { consoleApiPath, mockList } from 'src/__mocks__/integration/api';
import recordedNns from 'src/__mocks__/integration/recordings/nns.json' with { type: 'json' };
import recordedNodes from 'src/__mocks__/integration/recordings/nodes.json' with { type: 'json' };
import recordedSettingsPolicy from 'src/__mocks__/integration/recordings/policy-settings.json' with { type: 'json' };

import { describe, expect, it } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SettingsStep from './SettingsStep';

const NODES = consoleApiPath('', 'v1', 'nodes');
const NNS = consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkstates');

const SETTINGS_POLICY = recordedSettingsPolicy as unknown as V1NodeNetworkConfigurationPolicy;

const Harness = () => {
  const [policy, setPolicy] = useState<V1NodeNetworkConfigurationPolicy>(SETTINGS_POLICY);
  const update = (recipe: Parameters<typeof produce>[1]) =>
    setPolicy((current) => produce(current, recipe));

  return <SettingsStep policy={policy} setPolicy={update} />;
};

describe('SettingsStep', () => {
  it('keeps the typed bridge name in the bridge name field', async () => {
    mockList(NODES, recordedNodes.items);
    mockList(NNS, recordedNns.items);
    render(<Harness />);

    const bridgeName = document.querySelector<HTMLInputElement>('#bridge-name');
    await userEvent.clear(bridgeName);
    await userEvent.type(bridgeName, 'br-lab');

    expect(bridgeName).toHaveValue('br-lab');
  });

  it('keeps the typed MTU in the MTU field', async () => {
    mockList(NODES, recordedNodes.items);
    mockList(NNS, recordedNns.items);
    render(<Harness />);

    const mtu = document.querySelector<HTMLInputElement>('#mtu');
    await userEvent.clear(mtu);
    await userEvent.type(mtu, '1400');

    expect(mtu).toHaveValue(1400);
  });

  it('rejects an MTU outside the supported range', async () => {
    mockList(NODES, recordedNodes.items);
    mockList(NNS, recordedNns.items);
    render(<Harness />);

    const mtu = document.querySelector<HTMLInputElement>('#mtu');
    await userEvent.clear(mtu);
    await userEvent.type(mtu, '999999');

    expect(await screen.findByText('Value must be between 1,280 and 9,000.')).toBeInTheDocument();
  });
});
