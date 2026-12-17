import React from 'react';
import { consoleApiPath, mockList } from 'src/__mocks__/integration/api';
import { LocationProbe, RouterProvider, useNavigate } from 'src/__mocks__/integration/react-router';

import { describe, expect, it } from '@jest/globals';
import { Button } from '@patternfly/react-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TopologyDrawer from './TopologyDrawer';

const Harness = () => {
  const navigate = useNavigate();

  return (
    <>
      <LocationProbe />
      <Button onClick={() => navigate('/node-network-configuration?createPolicy=true')}>
        Open wizard
      </Button>
      <TopologyDrawer states={[]}>
        <Button>Topology background</Button>
      </TopologyDrawer>
    </>
  );
};

describe('TopologyDrawer', () => {
  it.each(['localnet', 'linux-bridge'])(
    'keeps the %s wizard open when selecting a portaled interface option',
    async (networkType) => {
      mockList(consoleApiPath('', 'v1', 'nodes'), [
        { metadata: { name: 'worker-0', labels: { 'node-role.kubernetes.io/worker': '' } } },
      ]);
      mockList(consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkstates'), [
        {
          metadata: { name: 'worker-0', ownerReferences: [{ name: 'worker-0' }] },
          status: {
            currentState: { interfaces: [{ name: 'eth1', type: 'ethernet', state: 'up' }] },
          },
        },
      ]);
      render(
        <RouterProvider>
          <Harness />
        </RouterProvider>,
      );
      await userEvent.click(screen.getByRole('button', { name: 'Open wizard' }));
      if (networkType === 'linux-bridge')
        await userEvent.click(await screen.findByRole('radio', { name: 'Linux bridge' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
      await screen.findByRole('heading', { name: 'Nodes configuration' });
      await userEvent.click(screen.getByRole('button', { name: 'Next' }));
      await userEvent.click(await screen.findByRole('radio', { name: /A single interface/ }));
      await userEvent.click(screen.getByPlaceholderText('Search and select from the list'));
      const option = await screen.findByRole('option', { name: 'eth1' });
      const panel = screen.getByRole('dialog', { name: 'Topology side panel' });
      // PatternFly places this menu outside the drawer's DOM subtree.
      expect(panel.contains(option)).toBe(false);
      await userEvent.click(option);
      expect(screen.getByRole('dialog', { name: 'Topology side panel' })).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Search and select from the list')).toHaveValue('eth1');
      expect(screen.getByTestId('location')).toHaveTextContent('createPolicy=true');
      expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

      await userEvent.click(screen.getByRole('button', { name: 'Topology background' }));
      await waitFor(() =>
        expect(screen.getByTestId('location')).not.toHaveTextContent('createPolicy=true'),
      );
    },
  );
});
