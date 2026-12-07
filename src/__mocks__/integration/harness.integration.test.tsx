import React from 'react';

import { expect, it } from '@jest/globals';
import { type K8sResourceCommon, useK8sWatchResource } from '@openshift-console/dynamic-plugin-sdk';
import { render, screen } from '@testing-library/react';

import { consoleApiPath, mockList } from './api';
import { consoleApiPathFor } from './dynamic-plugin-sdk';

const NodeList = () => {
  const [nodes, loaded] = useK8sWatchResource<K8sResourceCommon[]>({
    groupVersionKind: { kind: 'Node', version: 'v1' },
    isList: true,
  });

  if (!loaded) return <div>loading</div>;

  return <div data-testid="node-names">{nodes?.map((node) => node.metadata?.name).join(',')}</div>;
};

it('serves a recorded list through the SDK shim and MSW', async () => {
  mockList(consoleApiPath('', 'v1', 'nodes'), [
    { apiVersion: 'v1', kind: 'Node', metadata: { name: 'worker-0' } },
    { apiVersion: 'v1', kind: 'Node', metadata: { name: 'worker-1' } },
  ]);

  render(<NodeList />);

  expect(await screen.findByTestId('node-names')).toHaveTextContent('worker-0,worker-1');
});

it('resolves plugin model plurals the same way the console proxy does', () => {
  expect(
    consoleApiPathFor({
      group: 'nmstate.io',
      kind: 'NodeNetworkConfigurationPolicy',
      version: 'v1',
    }),
  ).toBe('/apis/nmstate.io/v1/nodenetworkconfigurationpolicies');
});
