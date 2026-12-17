import React from 'react';
import { http, HttpResponse } from 'msw';
import { consoleApiPath, mockList } from 'src/__mocks__/integration/api';
import { LocationProbe, RouterProvider } from 'src/__mocks__/integration/react-router';
import recordedNns from 'src/__mocks__/integration/recordings/nns.json' with { type: 'json' };
import recordedNodes from 'src/__mocks__/integration/recordings/nodes.json' with { type: 'json' };
import { server } from 'src/__mocks__/integration/server';

import { describe, expect, it, jest } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CreatePolicyDrawer from './CreatePolicyDrawer';

const POLICIES = consoleApiPath('nmstate.io', 'v1', 'nodenetworkconfigurationpolicies');
const NODES = consoleApiPath('', 'v1', 'nodes');
const NNS = consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkstates');

const renderDrawer = () =>
  render(
    <RouterProvider>
      <LocationProbe />
      <CreatePolicyDrawer resetPolicyWizard={jest.fn()} />
    </RouterProvider>,
  );

const nextButton = () => screen.getByRole('button', { name: 'Next' });

describe('CreatePolicyDrawer', () => {
  it.each([
    { bonded: false, createAnother: false, noUplink: false },
    { bonded: true, createAnother: false, noUplink: false },
    { bonded: false, createAnother: true, noUplink: false },
    { bonded: true, createAnother: false, noUplink: true },
  ])(
    'creates a Linux bridge (bonded=$bonded, createAnother=$createAnother, noUplink=$noUplink)',
    async ({ bonded, createAnother, noUplink }) => {
      mockList(NODES, recordedNodes.items);
      // Provide two unused NICs on each selected node.
      mockList(
        NNS,
        recordedNns.items.map((nns) => ({
          ...nns,
          metadata: {
            ...nns.metadata,
            ownerReferences: [
              { apiVersion: 'v1', kind: 'Node', name: nns.metadata.name, uid: nns.metadata.uid },
            ],
          },
          status: {
            ...nns.status,
            currentState: {
              ...nns.status.currentState,
              interfaces: [
                ...nns.status.currentState.interfaces,
                { name: 'testnic1', type: 'ethernet', state: 'up', mtu: 1500 },
                { name: 'testnic2', type: 'ethernet', state: 'up', mtu: 1500 },
              ],
            },
          },
        })),
      );
      let created: V1NodeNetworkConfigurationPolicy | undefined;
      server.use(
        http.post(POLICIES, async ({ request }) => {
          created = (await request.json()) as V1NodeNetworkConfigurationPolicy;
          return HttpResponse.json(created);
        }),
      );
      renderDrawer();
      await userEvent.click(await screen.findByRole('radio', { name: 'Linux bridge' }));
      expect(document.querySelector('#physical-network-name')).not.toBeInTheDocument();
      await userEvent.click(nextButton());
      await screen.findByDisplayValue(/^policy-/);
      await userEvent.click(nextButton());
      expect(screen.queryByRole('radio', { name: /Default node network/ })).not.toBeInTheDocument();
      expect(nextButton()).toBeDisabled();
      if (bonded) {
        await userEvent.click(screen.getByRole('radio', { name: /Bonding interface/ }));
        await userEvent.click(
          screen.getByRole('button', { name: /Multiple options can be selected/ }),
        );
        await userEvent.click(await screen.findByRole('checkbox', { name: 'testnic1' }));
        await userEvent.click(screen.getByRole('checkbox', { name: 'testnic2' }));
        await userEvent.click(
          screen.getByRole('button', { name: /Multiple options can be selected/ }),
        );
        await userEvent.click(screen.getByRole('button', { name: /Active \/ Backup/ }));
        expect(
          screen.queryByRole('menuitem', { name: /Open vSwitch SLB/ }),
        ).not.toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
      } else {
        const select =
          document.querySelector<HTMLInputElement>('[data-test-id="ethernet-name"] input') ||
          screen.getByPlaceholderText('Search and select from the list');
        await userEvent.click(select);
        await userEvent.click(await screen.findByRole('option', { name: 'testnic1' }));
      }
      if (noUplink) {
        await userEvent.click(screen.getByRole('radio', { name: 'No physical uplink' }));
        expect(
          screen.getByText(
            'Provides connectivity only between workloads on the same node. No connectivity to other nodes or the physical network.',
          ),
        ).toBeInTheDocument();
        expect(document.querySelector('#bonding-name')).not.toBeInTheDocument();
        expect(
          screen.queryByPlaceholderText('Search and select from the list'),
        ).not.toBeInTheDocument();
        // An unfinished single-interface choice must still require a selection.
        await userEvent.click(screen.getByRole('radio', { name: /A single interface/ }));
        expect(nextButton()).toBeDisabled();
        await userEvent.click(screen.getByRole('radio', { name: 'No physical uplink' }));
      }
      await waitFor(() => expect(nextButton()).toBeEnabled());
      await userEvent.click(nextButton());
      const bridgeName = document.querySelector<HTMLInputElement>('#bridge-name');
      await userEvent.clear(bridgeName);
      await userEvent.type(bridgeName, 'br-vms');
      await userEvent.type(document.querySelector<HTMLInputElement>('#mtu'), '1400');
      await userEvent.click(nextButton());
      expect(
        await screen.findByText('Connect virtual machines to this bridge'),
      ).toBeInTheDocument();
      expect(
        document.querySelector('[data-test-id="review-physical-network-name"]'),
      ).not.toBeInTheDocument();
      if (noUplink)
        expect(
          screen.getByText('No physical uplink (same-node connectivity only)'),
        ).toBeInTheDocument();
      if (createAnother)
        await userEvent.click(
          screen.getByRole('checkbox', { name: 'Create another node network configuration' }),
        );
      await userEvent.click(screen.getByRole('button', { name: 'Create network' }));
      await waitFor(() => expect(created).toBeDefined());
      expect(created.spec.desiredState.ovn).toBeUndefined();
      expect(created.spec.desiredState.interfaces[0]).toMatchObject({
        name: 'br-vms',
        type: 'linux-bridge',
        mtu: '1400',
        ipv4: { enabled: false },
        ipv6: { enabled: false },
        bridge: {
          options: { stp: { enabled: false } },
          port: noUplink ? [] : [{ name: bonded ? expect.stringMatching(/^bond-/) : 'testnic1' }],
        },
      });
      if (bonded && !noUplink)
        expect(created.spec.desiredState.interfaces[1]).toMatchObject({
          type: 'bond',
          'link-aggregation': { mode: 'active-backup', port: ['testnic1', 'testnic2'] },
        });
      expect(created.spec.desiredState.interfaces).toHaveLength(bonded && !noUplink ? 2 : 1);
      await waitFor(() =>
        expect(screen.getByTestId('location').textContent).toBe(
          createAnother
            ? '/node-network-configuration?createPolicy=true&networkType=linux-bridge'
            : `/k8s/cluster/nmstate.io~v1~NodeNetworkConfigurationPolicy/${created.metadata.name}`,
        ),
      );
    },
  );

  it('walks the wizard and creates the policy with the entered physical network name', async () => {
    mockList(NODES, recordedNodes.items);
    mockList(NNS, recordedNns.items);

    let created: V1NodeNetworkConfigurationPolicy | undefined;
    server.use(
      http.post(POLICIES, async ({ request }) => {
        created = (await request.json()) as V1NodeNetworkConfigurationPolicy;
        return HttpResponse.json(created);
      }),
    );

    renderDrawer();

    // Network identity: the step is blocked until the physical network name is set.
    const physicalNetworkName = await waitFor(() => {
      const input = document.querySelector<HTMLInputElement>('#physical-network-name');
      if (!input) {
        throw new Error('The physical network name field did not render');
      }
      return input;
    });
    expect(nextButton()).toBeDisabled();
    await userEvent.clear(physicalNetworkName);
    await userEvent.type(physicalNetworkName, 'physnet-lab');
    await userEvent.click(nextButton());

    // Nodes configuration.
    await waitFor(() => expect(document.querySelector('#policy-name')).toBeInTheDocument());
    const description = document.querySelector<HTMLInputElement>('#policy-description');
    await userEvent.clear(description);
    await userEvent.type(description, 'created by the integration test');
    await userEvent.click(nextButton());

    // Uplink connection: br-ex is the default, so the settings step is skipped.
    await waitFor(() =>
      expect(document.querySelector('#uplink-connection-radio-brex')).toBeInTheDocument(),
    );
    await userEvent.click(nextButton());

    // Review and create.
    await waitFor(() =>
      expect(
        document.querySelector('[data-test-id="review-physical-network-name"]'),
      ).toBeInTheDocument(),
    );
    expect(
      document.querySelector('[data-test-id="review-physical-network-name"]').textContent,
    ).toContain('physnet-lab');

    await userEvent.click(screen.getByRole('button', { name: 'Create network' }));

    await waitFor(() => expect(created).toBeDefined());
    expect(created.metadata.name).toMatch(/^policy-/);
    expect(created.metadata.annotations?.description).toBe('created by the integration test');
    expect(created.spec.desiredState.ovn['bridge-mappings'][0]).toMatchObject({
      bridge: 'br-ex',
      localnet: 'physnet-lab',
    });
    // The drawer closes onto the new policy's details page.
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        `/k8s/cluster/nmstate.io~v1~NodeNetworkConfigurationPolicy/${created.metadata.name}`,
      ),
    );
  });
});
