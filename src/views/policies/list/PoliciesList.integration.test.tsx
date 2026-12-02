import React from 'react';
import { consoleApiPath, findByMetadataName, mockList } from 'src/__mocks__/integration/api';
import { LocationProbe, RouterProvider, useLocation } from 'src/__mocks__/integration/react-router';
import recordedNnces from 'src/__mocks__/integration/recordings/nnces.json' with { type: 'json' };
import recordedNncps from 'src/__mocks__/integration/recordings/nncps.json' with { type: 'json' };
import recordedNodes from 'src/__mocks__/integration/recordings/nodes.json' with { type: 'json' };
import PolicyDetailsPage from 'src/views/policies/details/PolicyDetailsPage';

import { describe, expect, it } from '@jest/globals';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  V1beta1NodeNetworkConfigurationEnactment,
  V1NodeNetworkConfigurationPolicy,
} from '@types';

import PoliciesList from './PoliciesList';

const POLICIES = consoleApiPath('nmstate.io', 'v1', 'nodenetworkconfigurationpolicies');
const ENACTMENTS = consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkconfigurationenactments');
const NODES = consoleApiPath('', 'v1', 'nodes');

const POLICY = findByMetadataName(
  recordedNncps.items,
  'pw-int-fixture',
) as unknown as V1NodeNetworkConfigurationPolicy;
const ENACTMENT_NAMES = (
  recordedNnces.items as unknown as V1beta1NodeNetworkConfigurationEnactment[]
).map((enactment) => enactment.metadata.name);

const mockCluster = (policies: unknown[] = recordedNncps.items) => {
  mockList(POLICIES, policies);
  mockList(ENACTMENTS, recordedNnces.items);
  mockList(NODES, recordedNodes.items);
};

const renderList = () =>
  render(
    <RouterProvider>
      <PoliciesList />
      <LocationProbe />
    </RouterProvider>,
  );

/** Console page routing: the list gives way to the details page after a name click. */
const renderRoutedList = () => {
  const Routes = () => {
    const { pathname } = useLocation();
    return pathname.endsWith(`/${POLICY.metadata.name}`) ? (
      <PolicyDetailsPage obj={POLICY} />
    ) : (
      <PoliciesList />
    );
  };

  return render(
    <RouterProvider>
      <Routes />
    </RouterProvider>,
  );
};

const groupFor = async (term: string): Promise<HTMLElement> => {
  const group = (await screen.findByText(term)).closest('.pf-c-description-list__group');
  if (!group) {
    throw new Error(`No description group rendered for "${term}"`);
  }
  return group as HTMLElement;
};

describe('PoliciesList over the recorded console API payloads', () => {
  it('renders the recorded policy with its enactment count', async () => {
    mockCluster();
    renderList();

    expect(await screen.findByRole('link', { name: POLICY.metadata.name })).toBeInTheDocument();
    expect(screen.getByText(`${recordedNnces.items.length} nodes`)).toBeInTheDocument();
    expect(screen.getByText('Enactment states')).toBeInTheDocument();
  });

  it('opens the policy details page when the user clicks the policy name', async () => {
    mockCluster();
    renderRoutedList();

    await userEvent.click(await screen.findByRole('link', { name: POLICY.metadata.name }));

    expect(await screen.findByText('Policy details')).toBeInTheDocument();
    expect((await groupFor('Type')).textContent).toContain('dummy');
    expect((await groupFor('Network state')).textContent).toContain('up');
    expect((await groupFor('IP configuration')).textContent).toContain('None');
  });

  it('opens the enactments drawer from the status count and expands an enactment', async () => {
    mockCluster();
    renderList();

    await userEvent.click(await screen.findByRole('button', { name: '3 Available' }));

    const drawer = await screen.findByLabelText('Policy enactments drawer');
    expect(within(drawer).getByText('Matched nodes summary')).toBeInTheDocument();
    for (const name of ENACTMENT_NAMES) {
      expect(within(drawer).getByText(name)).toBeInTheDocument();
    }

    await userEvent.click(within(drawer).getByRole('button', { name: ENACTMENT_NAMES[0] }));

    expect((await within(drawer).findAllByText('successfully reconciled')).length).toBeGreaterThan(
      0,
    );
  });

  it('filters the list by enactment state through the toolbar filter', async () => {
    mockCluster();
    renderList();

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Available' }));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: POLICY.metadata.name })).toBeInTheDocument(),
    );

    await userEvent.click(screen.getByRole('checkbox', { name: 'Available' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Failing' }));

    expect(
      await screen.findByText('No node network configuration policies defined yet'),
    ).toBeInTheDocument();
  });

  it('starts the create form from the empty state', async () => {
    mockCluster([]);
    renderList();

    expect(
      await screen.findByText('No node network configuration policies defined yet'),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Create NodeNetworkConfigurationPolicy' }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toContain(
        'NodeNetworkConfigurationPolicy/~new/form',
      ),
    );
  });
});
