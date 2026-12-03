import React from 'react';
import { consoleApiPath, mockList } from 'src/__mocks__/integration/api';
import { RouterProvider } from 'src/__mocks__/integration/react-router';
import recordedNns from 'src/__mocks__/integration/recordings/nns.json' with { type: 'json' };
import recordedNodes from 'src/__mocks__/integration/recordings/nodes.json' with { type: 'json' };
import StatesList from 'src/views/states/list/StatesList';

import { describe, expect, it } from '@jest/globals';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { V1beta1NodeNetworkState } from '@types';

import lldpList from '../../../../cypress/fixtures/NodeNetworkStatusWithLLDP.json' with { type: 'json' };

const NNS = consoleApiPath('nmstate.io', 'v1beta1', 'nodenetworkstates');
const NODES = consoleApiPath('', 'v1', 'nodes');

const renderList = () => {
  render(
    <RouterProvider>
      <StatesList />
    </RouterProvider>,
  );
};

const mockCluster = (states: unknown[] = recordedNns.items) => {
  mockList(NNS, states);
  mockList(NODES, recordedNodes.items);
};

/** Names rendered in the visible state rows, in DOM order. */
const visibleStateNames = (): string[] =>
  [...document.querySelectorAll<HTMLAnchorElement>('tbody tr:not([hidden]) td a')].map(
    (link) => link.textContent,
  );

/** release-4.14 has no Expand-all control; expand each PatternFly row toggle. */
const expandAllRows = async (): Promise<void> => {
  await waitFor(() => {
    if (document.querySelectorAll('[id^="expand-interfaces-list"]').length === 0) {
      throw new Error('No row expand toggles rendered');
    }
  });
  const toggles = [
    ...document.querySelectorAll<HTMLButtonElement>('[id^="expand-interfaces-list"]'),
  ];
  for (const toggle of toggles) {
    await userEvent.click(toggle);
  }
};
type LldpState = {
  metadata: { name: string };
  status: {
    currentState: {
      interfaces: {
        name: string;
        type: string;
        lldp?: {
          enabled?: boolean;
          neighbors?: Record<string, unknown>[][];
        };
      }[];
    };
  };
};

const LLDP_STATE = (lldpList.items as unknown as LldpState[]).find((state) =>
  state.status.currentState.interfaces.some((iface) => iface.lldp?.enabled),
);
const LLDP_STATE_NAME = LLDP_STATE.metadata.name;
const LLDP_INTERFACE = LLDP_STATE.status.currentState.interfaces.find(
  (iface) => iface.lldp?.enabled,
);
const LLDP_NEIGHBOUR_SYSTEM_NAME = LLDP_INTERFACE.lldp.neighbors
  .flat()
  .find((tlv) => 'system-name' in tlv)?.['system-name'] as string;
const LLDP_NEIGHBOUR_CHASSIS_ID = LLDP_INTERFACE.lldp.neighbors
  .flat()
  .find((tlv) => 'chassis-id' in tlv)?.['chassis-id'] as string;

describe('StatesList over the recorded console API payloads', () => {
  it('shows the empty state when the cluster has no NodeNetworkState', async () => {
    mockCluster([]);
    renderList();

    expect(await screen.findByText('No NodeNetworkStates found')).toBeInTheDocument();
  });

  it('renders one row per recorded NodeNetworkState', async () => {
    mockCluster();
    renderList();

    for (const state of recordedNns.items) {
      expect(await screen.findByText(state.metadata.name)).toBeInTheDocument();
    }
  });


  it('expands every row and groups its interfaces by type', async () => {
    mockCluster();
    renderList();

    await expandAllRows();

    const types = new Set(
      recordedNns.items
        .flatMap((state) =>
          (state.status.currentState.interfaces as { type: string }[]).map((iface) => iface.type),
        )
        .filter((type) => type !== 'loopback'),
    );
    for (const type of types) {
      expect((await screen.findAllByText(type)).length).toBeGreaterThan(0);
    }
    expect(document.querySelectorAll('[data-test$="-open-drawer"]').length).toBeGreaterThan(0);
  });

  it('opens the interface drawer from an expanded row', async () => {
    mockCluster();
    renderList();

    await expandAllRows();
    const interfaceButton = await waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-test$="-open-drawer"]');
      if (!button) {
        throw new Error('No interface row rendered');
      }
      return button;
    });

    await userEvent.click(interfaceButton);

    const drawer = await screen.findByLabelText('Interface drawer');
    expect(within(drawer).getByText(interfaceButton.textContent)).toBeInTheDocument();
    expect(within(drawer).getByText('Details')).toBeInTheDocument();
    expect(within(drawer).getByText('LLDP')).toBeInTheDocument();
    expect(drawer.textContent).toContain('MAC Address');
  });

  it('shows LLDP neighbours in the interface drawer', async () => {
    mockList(NNS, lldpList.items);
    mockList(NODES, recordedNodes.items);
    renderList();

    await expandAllRows();
    const interfaceButton = await waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>(
        `[data-test="ethernet-${LLDP_INTERFACE.name}-open-drawer"]`,
      );
      if (!button) {
        throw new Error('No LLDP interface row rendered');
      }
      return button;
    });

    await userEvent.click(interfaceButton);

    const drawer = await screen.findByLabelText('Interface drawer');
    expect(within(drawer).getByText('Enabled')).toBeInTheDocument();
    expect(within(drawer).getByText('Neighbors')).toBeInTheDocument();
    // The neighbour fields render as "System Name: <value>" inside one stack item.
    expect(drawer.textContent).toContain(LLDP_NEIGHBOUR_SYSTEM_NAME);
    expect(drawer.textContent).toContain('MAC Address');
    // The chassis label comes from the TLV's `_description`, which is the protocol name; the
    // Cypress suite asserts on the same label, so a sanitizer that redacts it fails here first.
    expect(drawer.textContent).toContain(`MAC address: ${LLDP_NEIGHBOUR_CHASSIS_ID}`);
    expect(drawer.textContent).toContain('Port');
    expect(drawer.textContent).toContain('VLANS');
  });

  // release-4.14 PatternFly Table has no column-sort controls (those landed later).

  it('narrows the list through the interface state checkbox filter', async () => {
    mockCluster();
    renderList();

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Down' }));

    // Literal names from the committed recording; re-record and update them together.
    await waitFor(() => expect(visibleStateNames()).toEqual(['worker-0', 'worker-1']));
  });

  // release-4.14 has no LLDP row/search filters (those landed on later releases).
});
