import { describe, expect, it } from '@jest/globals';
import type { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';

import { getInitialPolicy } from './initialState';
import { updateBridgeName, updateNetworkType, uplinkSettingsValid } from './utils';

const policy = (interfaces: unknown[], bridge: string): V1NodeNetworkConfigurationPolicy =>
  ({
    spec: {
      desiredState: {
        interfaces,
        ovn: { 'bridge-mappings': [{ bridge, localnet: 'physnet-lab' }] },
      },
    },
  }) as V1NodeNetworkConfigurationPolicy;

describe('uplinkSettingsValid', () => {
  it('accepts the br-ex uplink without extra configuration', () => {
    expect(uplinkSettingsValid(policy([], 'br-ex'))).toBe(true);
  });

  // NUM_INTERFACES_FOR_SINGLE_INTERFACE_UPLINK is 2 in the implementation, so the
  // validation requires two bridge ports even though the option is a single device.
  it('accepts a single-device uplink with the configured number of bridge ports', () => {
    const single = policy(
      [
        {
          bridge: { port: [{ name: 'eth0' }, { name: 'eth1' }] },
          name: 'br0',
          type: 'ovs-bridge',
        },
      ],
      'br0',
    );
    expect(uplinkSettingsValid(single)).toBe(true);
  });

  it('rejects a single-device uplink with fewer ports than the constant requires', () => {
    const multi = policy(
      [{ bridge: { port: [{ name: 'eth0' }] }, name: 'br0', type: 'ovs-bridge' }],
      'br0',
    );
    expect(uplinkSettingsValid(multi)).toBe(false);
  });

  it('requires exactly one named uplink port for a Linux bridge', () => {
    const linux = getInitialPolicy('linux');
    updateNetworkType(linux, true);
    expect(uplinkSettingsValid(linux)).toBe(false);
    linux.spec.desiredState.interfaces[0].bridge.port = [{ name: '' }];
    expect(uplinkSettingsValid(linux)).toBe(false);
    linux.spec.desiredState.interfaces[0].bridge.port = [{ name: 'eth1' }];
    expect(uplinkSettingsValid(linux)).toBe(true);
  });

  it('requires an aggregation mode for a bonding uplink', () => {
    const bond = (aggregation: Record<string, unknown>) =>
      policy(
        [
          { 'link-aggregation': aggregation, name: 'bond0', type: 'bond' },
          { name: 'br0', type: 'linux-bridge' },
        ],
        'br0',
      );

    expect(uplinkSettingsValid(bond({ mode: 'active-backup', port: ['eth1', 'eth2'] }))).toBe(true);
    expect(uplinkSettingsValid(bond({ port: ['eth1', 'eth2'] }))).toBe(false);
    expect(uplinkSettingsValid(bond({ mode: 'active-backup', port: ['eth1'] }))).toBe(false);
  });

  it('accepts an explicitly empty port list only for Linux bridges', () => {
    const linux = getInitialPolicy('linux');
    updateNetworkType(linux, true);
    expect(uplinkSettingsValid(linux)).toBe(false);
    linux.spec.desiredState.interfaces[0].bridge.port = [];
    expect(uplinkSettingsValid(linux)).toBe(true);
    expect(
      uplinkSettingsValid(
        policy([{ name: 'ovs-br1', type: 'ovs-bridge', bridge: { port: [] } }], 'ovs-br1'),
      ),
    ).toBe(false);
  });
});

describe('updateNetworkType', () => {
  it('resets incompatible configuration while preserving policy metadata and nodes', () => {
    const current = getInitialPolicy('test-policy', 'physnet');
    const metadata = current.metadata;
    const selector = current.spec.nodeSelector;
    updateNetworkType(current, true);
    updateBridgeName(current, 'br-vms');
    expect(current.spec.desiredState.ovn).toBeUndefined();
    expect(current.spec.desiredState.interfaces).toEqual([
      expect.objectContaining({
        name: 'br-vms',
        type: 'linux-bridge',
        ipv4: { enabled: false },
        ipv6: { enabled: false },
      }),
    ]);
    updateNetworkType(current, false, 'physnet');
    expect(current.spec.desiredState.interfaces).toBeUndefined();
    expect(current.spec.desiredState.ovn['bridge-mappings'][0]).toMatchObject({
      bridge: 'br-ex',
      localnet: 'physnet',
    });
    expect(current.metadata).toBe(metadata);
    expect(current.spec.nodeSelector).toBe(selector);
  });
});
