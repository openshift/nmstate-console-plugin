import {
  InterfaceType,
  NodeNetworkConfigurationInterfaceBridgePort,
  V1NodeNetworkConfigurationPolicy,
} from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import {
  DEFAULT_OVN_BRIDGE_NAME,
  DEFAULT_OVS_BRIDGE_NAME,
  LINK_AGGREGATION,
  MIN_NUM_INTERFACES_FOR_BOND,
  NUM_INTERFACES_FOR_SINGLE_INTERFACE_UPLINK,
} from '@utils/components/PolicyForm/PolicyWizard/utils/constants';
import {
  getInitialLinuxBondInterface,
  getInitialLinuxBridgeInterface,
  getInitialPolicy,
} from '@utils/components/PolicyForm/PolicyWizard/utils/initialState';
import { ConnectionOption } from '@utils/components/PolicyForm/PolicyWizard/utils/types';
import { getRandomChars, isEmpty } from '@utils/helpers';
import {
  getAggregationMode,
  getBond,
  getBondInterface,
  getBondName,
  getBondPortNames,
  getBondPorts,
  getBridgeInterface,
  getBridgeManagementInterface,
  getBridgePorts,
  getLinkAggregationSettings,
  getOVNBridgeMapping,
  getOVNBridgeName,
  getOVSBridgeBondPort,
  isLinuxBridge,
} from '@utils/resources/policies/selectors';
import { getPolicyInterfaces } from '@utils/resources/policies/utils';

import { NodeNetworkConfigurationInterfaceBondMode as AggregationMode } from '../../../../../nmstate-types/custom-models/NodeNetworkConfigurationInterfaceBondMode';

export const generateBondName = () => `bond-${getRandomChars(10)}`;

export const updateNetworkType = (
  policy: V1NodeNetworkConfigurationPolicy,
  linuxBridge: boolean,
  physicalNetworkName?: string,
) => {
  policy.spec.desiredState = linuxBridge
    ? { interfaces: [getInitialLinuxBridgeInterface()] }
    : getInitialPolicy(policy.metadata.name, physicalNetworkName).spec.desiredState;
};

const uplinkPortsValid = (policy: V1NodeNetworkConfigurationPolicy) => {
  const uplinkConnectionOption = getUplinkConnectionOption(policy);

  if (uplinkConnectionOption === ConnectionOption.SINGLE_DEVICE)
    return (
      getBridgePorts(policy)?.length ===
        (isLinuxBridge(policy) ? 1 : NUM_INTERFACES_FOR_SINGLE_INTERFACE_UPLINK) &&
      getBridgePorts(policy).every((port) => !isEmpty(port.name))
    );

  if (uplinkConnectionOption === ConnectionOption.BONDING_INTERFACE) {
    const numPortNames = getBondPorts(policy)?.length;
    return numPortNames >= MIN_NUM_INTERFACES_FOR_BOND;
  }
};

export const uplinkSettingsValid = (policy: V1NodeNetworkConfigurationPolicy): boolean => {
  const uplinkConnectionOption = getUplinkConnectionOption(policy);
  if (
    uplinkConnectionOption === ConnectionOption.BREX ||
    uplinkConnectionOption === ConnectionOption.NO_UPLINK
  )
    return true;

  if (uplinkConnectionOption === ConnectionOption.SINGLE_DEVICE) return uplinkPortsValid(policy);

  if (uplinkConnectionOption === ConnectionOption.BONDING_INTERFACE)
    return uplinkPortsValid(policy) && !isEmpty(getAggregationMode(policy));
};

export const getUplinkConnectionOption = (policy: V1NodeNetworkConfigurationPolicy) => {
  if (getOVNBridgeName(policy) === DEFAULT_OVN_BRIDGE_NAME) return ConnectionOption.BREX;
  if (getBondName(policy)) return ConnectionOption.BONDING_INTERFACE;
  // An explicit empty list means no uplink; an omitted list is an unfinished single-NIC choice.
  if (isLinuxBridge(policy) && getBridgeInterface(policy)?.bridge?.port?.length === 0)
    return ConnectionOption.NO_UPLINK;
  return ConnectionOption.SINGLE_DEVICE;
};

export const updateBridgeName = (
  policy: V1NodeNetworkConfigurationPolicy,
  newBridgeName: string,
) => {
  const mapping = getOVNBridgeMapping(policy);
  if (mapping) mapping.bridge = newBridgeName;
  const bridgeInterface = getBridgeInterface(policy);
  if (bridgeInterface) bridgeInterface.name = newBridgeName;

  const ovsInterface = getBridgeManagementInterface(policy);
  if (ovsInterface) {
    const oldOVSInterfaceName = ovsInterface.name;
    ovsInterface.name = newBridgeName;
    const ovsPort = getBridgePorts(policy)?.find((port) => port?.name === oldOVSInterfaceName);
    if (ovsPort) ovsPort.name = newBridgeName;
  }
};

const isCustomBridgeName = (bridgeName: string) =>
  bridgeName && bridgeName !== DEFAULT_OVN_BRIDGE_NAME && bridgeName !== DEFAULT_OVS_BRIDGE_NAME;

export const updateBridgeNameAfterOptionChange = (
  policy: V1NodeNetworkConfigurationPolicy,
  bridgeName: string,
) => {
  const isCustomName = isCustomBridgeName(bridgeName);
  if (isCustomName) updateBridgeName(policy, bridgeName);
  else updateBridgeName(policy, DEFAULT_OVS_BRIDGE_NAME);
};

export const isLinuxBond = (policy: V1NodeNetworkConfigurationPolicy) =>
  getBondInterface(policy)?.[LINK_AGGREGATION];

export const isOVSBond = (policy: V1NodeNetworkConfigurationPolicy) => getOVSBridgeBondPort(policy);

export const getPortNamesAsPorts = (portNames: string[]) =>
  portNames.map((name) => {
    return { name } as NodeNetworkConfigurationInterfaceBridgePort;
  });

export const updateBondName = (policy: V1NodeNetworkConfigurationPolicy, newName: string) => {
  if (isLinuxBond(policy)) {
    const oldName = getBondName(policy);
    const existingBridgePorts = getBridgePorts(policy).filter((port) => port?.name !== oldName);
    getBridgeInterface(policy).bridge.port = [...existingBridgePorts, { name: newName }];
  }

  getBond(policy).name = newName;
};

export const updateBondInterfaces = (
  policy: V1NodeNetworkConfigurationPolicy,
  portNames: string[],
) => {
  if (isLinuxBond(policy)) {
    getLinkAggregationSettings(policy).port = portNames;
  }

  if (isOVSBond(policy)) {
    getLinkAggregationSettings(policy).port = getPortNamesAsPorts(portNames);
  }

  getLinkAggregationSettings(policy).port = getBondPorts(policy);
};

const updateLinuxBonding = (
  policy: V1NodeNetworkConfigurationPolicy,
  bondPortNames: string[],
  selectedAggregationMode: string,
) => {
  const bondInterface = getBondInterface(policy);

  if (!bondInterface) {
    const bondName = getBondName(policy);
    const interfaces = getPolicyInterfaces(policy);
    policy.spec.desiredState.interfaces = [
      ...interfaces,
      getInitialLinuxBondInterface(bondName, bondPortNames, selectedAggregationMode),
    ];
    const existingBridgePorts = getBridgePorts(policy).filter((port) => !port?.[LINK_AGGREGATION]);
    getBridgeInterface(policy).bridge.port = [...existingBridgePorts, { name: bondName }];
  } else {
    getLinkAggregationSettings(policy).mode = selectedAggregationMode;
  }
};

const updateOVSBonding = (
  policy: V1NodeNetworkConfigurationPolicy,
  bondPortNames: string[],
  selectedAggregationMode: string,
) => {
  const bridgeBondPort = getOVSBridgeBondPort(policy);

  if (!bridgeBondPort) {
    const bridgePorts = getBridgePorts(policy)?.filter(
      (port) => port?.name !== getBondName(policy),
    );
    getBridgeInterface(policy).bridge.port = [
      ...bridgePorts,
      {
        name: getBondName(policy),
        [LINK_AGGREGATION]: {
          mode: selectedAggregationMode,
          port: getPortNamesAsPorts(bondPortNames),
        },
      },
    ];
    policy.spec.desiredState.interfaces = getPolicyInterfaces(policy)?.filter(
      (iface) => iface?.type !== InterfaceType.BOND,
    );
  } else {
    getLinkAggregationSettings(policy).mode = selectedAggregationMode;
  }
};

export const updateBondType = (
  policy: V1NodeNetworkConfigurationPolicy,
  selectedAggregationMode: string,
) => {
  const bondPortNames = getBondPortNames(policy);

  if (selectedAggregationMode === AggregationMode.BALANCE_SLB) {
    updateOVSBonding(policy, bondPortNames, selectedAggregationMode);
  } else {
    updateLinuxBonding(policy, bondPortNames, selectedAggregationMode);
  }
};
