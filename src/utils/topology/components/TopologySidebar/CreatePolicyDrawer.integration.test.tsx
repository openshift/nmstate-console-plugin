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
