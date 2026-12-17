import React, { FC, useState } from 'react';
import { Trans } from 'react-i18next';
import { Updater } from 'use-immer';

import { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import {
  Content,
  Form,
  FormGroup,
  Radio,
  TextInput,
  Title,
  ValidatedOptions,
} from '@patternfly/react-core';
import FormGroupHelperText from '@utils/components/FormGroupHelperText/FormGroupHelperText';
import { useNMStateTranslation } from '@utils/hooks/useNMStateTranslation';
import { OVN_BRIDGE_MAPPINGS } from '@utils/resources/ovn/constants';
import { getOVNLocalnet, isLinuxBridge } from '@utils/resources/policies/selectors';

import { updateNetworkType } from '../../utils/utils';

import './NetworkIdentity.scss';

type NetworkIdentityProps = {
  policy: V1NodeNetworkConfigurationPolicy;
  setPolicy: Updater<V1NodeNetworkConfigurationPolicy>;
  allowNetworkTypeSelection?: boolean;
  physicalNetworkName: string;
  setPhysicalNetworkName: (name: string) => void;
};

const NetworkIdentity: FC<NetworkIdentityProps> = ({
  setPolicy,
  policy,
  allowNetworkTypeSelection = true,
  physicalNetworkName,
  setPhysicalNetworkName,
}) => {
  const { t } = useNMStateTranslation();
  const [nameIsValid, setNameIsValid] = useState<boolean>(true);
  const linuxBridge = isLinuxBridge(policy);

  const nameValidation = nameIsValid ? ValidatedOptions.default : ValidatedOptions.error;

  return (
    <Form className="network-identity-step">
      <Title headingLevel="h3">{t('Network identity')}</Title>
      {allowNetworkTypeSelection && (
        <FormGroup label={t('Network type')} fieldId="network-type">
          <Radio
            id="network-type-localnet"
            name="network-type"
            label={t('OVN-Kubernetes localnet (recommended)')}
            isChecked={!linuxBridge}
            onChange={() =>
              setPolicy((draft) => updateNetworkType(draft, false, physicalNetworkName))
            }
          />
          <Radio
            id="network-type-linux-bridge"
            name="network-type"
            label={t('Linux bridge')}
            isChecked={linuxBridge}
            onChange={() => setPolicy((draft) => updateNetworkType(draft, true))}
          />
          <Content component="p">
            {t('Changing the network type resets the bridge and uplink settings.')}
          </Content>
        </FormGroup>
      )}
      <FormGroup fieldId="text">
        <Content component="p">
          {linuxBridge ? (
            t(
              'Create a Linux bridge on the selected nodes with a dedicated network interface, Linux bond, or no physical uplink for connectivity only on the same node. Then create a CNV Linux bridge NetworkAttachmentDefinition referencing this bridge to connect virtual machines.',
            )
          ) : (
            <Trans t={t} ns="plugin__nmstate-console-plugin">
              Let&apos;s configure Open vSwitch (OVS). First, to allow VirtualMachines (VMs) to
              connect to the data center network, a bridge must be created on the nodes. Then, you
              can expose access to the data center network through this bridge by defining a new VM
              network.
            </Trans>
          )}
        </Content>
      </FormGroup>
      {!linuxBridge && (
        <FormGroup
          label={t('Physical network name')}
          isRequired
          fieldId="physical-network-name-group"
        >
          <TextInput
            isRequired
            type="text"
            id="physical-network-name"
            name="physical-network-name"
            validated={nameValidation}
            value={getOVNLocalnet(policy) ?? ''}
            onChange={(_, newName) => {
              setPhysicalNetworkName(newName);
              setPolicy((draftPolicy) => {
                draftPolicy.spec.desiredState.ovn[OVN_BRIDGE_MAPPINGS][0].localnet = newName;
              });
              // TODO Fix validation
              setNameIsValid(true);
            }}
          />
          <FormGroupHelperText showOnError validated={nameValidation}>
            {t('This name is already in use. Use a different name to continue.')}
          </FormGroupHelperText>
        </FormGroup>
      )}
    </Form>
  );
};

export default NetworkIdentity;
