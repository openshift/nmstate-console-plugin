import React, { FC } from 'react';
import { Updater } from 'use-immer';

import { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { Content, Form, FormGroup, Radio, Stack, StackItem, Title } from '@patternfly/react-core';
import BondingInterfaceContent from '@utils/components/PolicyForm/PolicyWizard/steps/UplinkConnectionStep/components/BondingInterfaceContent/BondingInterfaceContent';
import SingleInterfaceContent from '@utils/components/PolicyForm/PolicyWizard/steps/UplinkConnectionStep/components/SingleInterfaceContent/SingleInterfaceContent';
import {
  DEFAULT_OVN_BRIDGE_NAME,
  DEFAULT_OVS_BRIDGE_NAME,
} from '@utils/components/PolicyForm/PolicyWizard/utils/constants';
import {
  getInitialBridgeManagementInterface,
  getInitialLinuxBondInterface,
  getInitialLinuxBridgeInterface,
  getInitialOVSBridgeInterface,
  getInitialOVSBridgeWithBond,
} from '@utils/components/PolicyForm/PolicyWizard/utils/initialState';
import { ConnectionOption } from '@utils/components/PolicyForm/PolicyWizard/utils/types';
import {
  generateBondName,
  getUplinkConnectionOption,
  updateBridgeName,
  updateBridgeNameAfterOptionChange,
} from '@utils/components/PolicyForm/PolicyWizard/utils/utils';
import { useNMStateTranslation } from '@utils/hooks/useNMStateTranslation';
import { getNodeSelector } from '@utils/resources/policies/getters';
import { getBridgeName, isLinuxBridge } from '@utils/resources/policies/selectors';

import { NodeNetworkConfigurationInterfaceBondMode as AggregationMode } from '../../../../../../nmstate-types/custom-models/NodeNetworkConfigurationInterfaceBondMode';
import useNodeInterfaces from '../../utils/hooks/useNodeInterfaces/useNodeInterfaces';

import './UplinkConnectionStep.scss';

type UplinkConnectionStepProps = {
  policy: V1NodeNetworkConfigurationPolicy;
  setPolicy: Updater<V1NodeNetworkConfigurationPolicy>;
};

const UplinkConnectionStep: FC<UplinkConnectionStepProps> = ({ setPolicy, policy }) => {
  const { t } = useNMStateTranslation();
  const nodeInterfacesData = useNodeInterfaces(getNodeSelector(policy));
  const connectionOption = getUplinkConnectionOption(policy);
  const linuxBridge = isLinuxBridge(policy);

  const handleConnectionOptionChange = (connOption: ConnectionOption) => {
    setPolicy((draftPolicy) => {
      const bridgeName = getBridgeName(draftPolicy);

      if (linuxBridge) {
        const bridge = getInitialLinuxBridgeInterface();
        bridge.name = bridgeName;
        if (connOption === ConnectionOption.NO_UPLINK) bridge.bridge.port = [];
        draftPolicy.spec.desiredState.interfaces = [bridge];
        if (connOption === ConnectionOption.BONDING_INTERFACE) {
          const bondName = generateBondName();
          bridge.bridge.port = [{ name: bondName }];
          draftPolicy.spec.desiredState.interfaces.push(
            getInitialLinuxBondInterface(bondName, [], AggregationMode.ACTIVE_BACKUP),
          );
        }
        return;
      }

      if (connOption === ConnectionOption.BREX) {
        delete draftPolicy.spec.desiredState.interfaces;
        updateBridgeName(draftPolicy, DEFAULT_OVN_BRIDGE_NAME);
      }

      if (connOption === ConnectionOption.SINGLE_DEVICE) {
        draftPolicy.spec.desiredState.interfaces = [
          getInitialOVSBridgeInterface([{ name: DEFAULT_OVS_BRIDGE_NAME }]),
          getInitialBridgeManagementInterface(),
        ];
        // Preserves user-entered name
        updateBridgeNameAfterOptionChange(draftPolicy, bridgeName);
      }

      if (connOption === ConnectionOption.BONDING_INTERFACE) {
        const bondName = generateBondName();
        draftPolicy.spec.desiredState.interfaces = [
          getInitialOVSBridgeWithBond(bondName, [{ name: DEFAULT_OVS_BRIDGE_NAME }]),
          getInitialBridgeManagementInterface(),
        ];
        // Preserves user-entered name
        updateBridgeNameAfterOptionChange(draftPolicy, bridgeName);
      }
    });
  };

  return (
    <Form className="uplink-connection-step">
      <Title headingLevel="h3">{t('Uplink connection')}</Title>
      <FormGroup fieldId="text">
        <Content component="p">
          {linuxBridge
            ? t(
                'Select a physical uplink or create a bridge for connectivity only on the same node.',
              )
            : t(
                'Select the network uplink that will provide connectivity to the physical network.',
              )}
        </Content>
      </FormGroup>
      <Stack hasGutter>
        {linuxBridge && (
          <StackItem>
            <Radio
              id="uplink-connection-radio-none"
              isChecked={connectionOption === ConnectionOption.NO_UPLINK}
              label={t('No physical uplink')}
              description={t(
                'Provides connectivity only between workloads on the same node. No connectivity to other nodes or the physical network.',
              )}
              name="uplink-connection-radio-group"
              onChange={() => handleConnectionOptionChange(ConnectionOption.NO_UPLINK)}
            />
          </StackItem>
        )}
        {!linuxBridge && (
          <StackItem>
            <Radio
              description={t(
                'Use the default node network to access the outside physical network.',
              )}
              id="uplink-connection-radio-brex"
              isChecked={connectionOption === ConnectionOption.BREX}
              label={<>{t('Default node network')}</>}
              name="uplink-connection-radio-group"
              onChange={() => handleConnectionOptionChange(ConnectionOption.BREX)}
            />
          </StackItem>
        )}
        <StackItem>
          <Radio
            description={t('Select the network interface to access the outside physical network.')}
            id="uplink-connection-radio-single"
            isChecked={connectionOption === ConnectionOption.SINGLE_DEVICE}
            label={t('A single interface')}
            name="uplink-connection-radio-group"
            onChange={() => handleConnectionOptionChange(ConnectionOption.SINGLE_DEVICE)}
          />
          <SingleInterfaceContent
            nodeInterfacesData={nodeInterfacesData}
            policy={policy}
            setPolicy={setPolicy}
            showContent={connectionOption === ConnectionOption.SINGLE_DEVICE}
          />
        </StackItem>
        <StackItem>
          <Radio
            description={t(
              'Configure bond network interfaces to access the outside physical network, to achieve better resilience and higher total throughput.',
            )}
            id="uplink-connection-radio-bonding"
            isChecked={connectionOption === ConnectionOption.BONDING_INTERFACE}
            label={t('Bonding interface')}
            name="uplink-connection-radio-group"
            onChange={() => handleConnectionOptionChange(ConnectionOption.BONDING_INTERFACE)}
          />
          <BondingInterfaceContent
            policy={policy}
            setPolicy={setPolicy}
            showContent={connectionOption === ConnectionOption.BONDING_INTERFACE}
          />
        </StackItem>
      </Stack>
    </Form>
  );
};

export default UplinkConnectionStep;
