import React, { Dispatch, FC, SetStateAction, useState } from 'react';
import { Updater } from 'use-immer';

import { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import { k8sCreate } from '@openshift-console/dynamic-plugin-sdk';
import {
  Alert,
  AlertVariant,
  Checkbox,
  Content,
  DescriptionList,
  Split,
  SplitItem,
  Stack,
  StackItem,
  Title,
} from '@patternfly/react-core';
import DetailItem from '@utils/components/DetailItem/DetailItem';
import { getDescription, getName } from '@utils/components/resources/selectors';
import SidebarEditor from '@utils/components/SidebarEditor/SidebarEditor';
import { SidebarEditorProvider } from '@utils/components/SidebarEditor/SidebarEditorContext';
import SidebarEditorSwitch from '@utils/components/SidebarEditor/SidebarEditorSwitch';
import { NO_DATA_DASH } from '@utils/constants';
import { useNMStateTranslation } from '@utils/hooks/useNMStateTranslation';
import {
  getBridgeName,
  getOVNBridgeName,
  getOVNLocalnet,
  isLinuxBridge,
} from '@utils/resources/policies/selectors';
import { getUplinkDisplayText } from '@utils/resources/policies/utils';

import NodeNetworkConfigurationPolicyModel from '../../../../../../console-models/NodeNetworkConfigurationPolicyModel';

import MTUDetailItem from './components/MTUDetailItem';

import './ReviewStep.scss';

type ReviewStepProps = {
  createAnotherPolicyState: [boolean, Dispatch<SetStateAction<boolean>>];
  policy: V1NodeNetworkConfigurationPolicy;
  creationError?: Error;
  setPolicy: Updater<V1NodeNetworkConfigurationPolicy>;
};

const ReviewStep: FC<ReviewStepProps> = ({
  createAnotherPolicyState,
  policy,
  creationError,
  setPolicy,
}) => {
  const { t } = useNMStateTranslation();
  const [error, setError] = useState<Error | null>(null);
  const [createAnotherPolicy, setCreateAnotherPolicy] = createAnotherPolicyState;

  const handleUpdate = (updatedPolicy: V1NodeNetworkConfigurationPolicy) => {
    setError(null);

    return k8sCreate<V1NodeNetworkConfigurationPolicy>({
      data: updatedPolicy,
      model: NodeNetworkConfigurationPolicyModel,
      queryParams: {
        dryRun: 'All',
      },
    })
      .then(() => setPolicy(updatedPolicy))
      .catch((err) => {
        setError(err);
        return Promise.reject(err);
      });
  };

  const errorMessage = error?.message || creationError?.message;

  return (
    <SidebarEditorProvider>
      <SidebarEditor
        onResourceUpdate={(updatedPolicy) => handleUpdate(updatedPolicy)}
        resource={policy}
      >
        <Stack>
          <StackItem>
            <Title className="pf-v6-u-mb-lg" headingLevel="h3">
              <Split className="review-step__title-split" hasGutter>
                <SplitItem>{t('Review')}</SplitItem>
                <SplitItem isFilled />
                <SplitItem>
                  <SidebarEditorSwitch />
                </SplitItem>
              </Split>
            </Title>
            <Content className="pf-v6-u-mb-md">
              {t(
                'Make sure all of your configuration details are correct before creating the network.',
              )}
            </Content>
            <DescriptionList
              isHorizontal
              horizontalTermWidthModifier={{
                default: '12ch',
                sm: '15ch',
                md: '20ch',
                lg: '28ch',
                xl: '30ch',
                '2xl': '35ch',
              }}
            >
              <DetailItem
                header={t('Network type')}
                description={
                  isLinuxBridge(policy) ? t('Linux bridge') : t('OVN-Kubernetes localnet')
                }
              />
              {!isLinuxBridge(policy) && (
                <DetailItem
                  header={t('Physical network name')}
                  description={getOVNLocalnet(policy) || NO_DATA_DASH}
                  testId="review-physical-network-name"
                />
              )}
              <DetailItem
                header={t('Node network configuration name')}
                description={getName(policy) || NO_DATA_DASH}
              />
              <DetailItem
                header={t('Network description')}
                description={getDescription(policy) || NO_DATA_DASH}
                testId="review-network-description"
              />
              <DetailItem
                header={t('Uplink connection')}
                description={getUplinkDisplayText(policy, t)}
              />
              <DetailItem
                header={t('Bridge name')}
                description={getBridgeName(policy) || getOVNBridgeName(policy) || NO_DATA_DASH}
              />
              <MTUDetailItem policy={policy} />
            </DescriptionList>
            {isLinuxBridge(policy) && (
              <Alert
                isInline
                variant={AlertVariant.info}
                className="pf-v6-u-mt-md"
                title={t('Connect virtual machines to this bridge')}
              >
                {t(
                  'After the policy is applied, create a CNV Linux bridge NetworkAttachmentDefinition referencing {{bridgeName}}.',
                  { bridgeName: getBridgeName(policy) },
                )}
              </Alert>
            )}
          </StackItem>
          <StackItem isFilled />
          <StackItem>
            {errorMessage && (
              <Alert
                isInline
                variant={AlertVariant.danger}
                title={t('An error occurred')}
                className="pf-v6-u-mb-md"
              >
                {errorMessage}
              </Alert>
            )}
            <Checkbox
              label={t('Create another node network configuration')}
              id="create-new-vm-network"
              isChecked={createAnotherPolicy}
              onChange={(_, newValue) => setCreateAnotherPolicy(newValue)}
            />
          </StackItem>
        </Stack>
      </SidebarEditor>
    </SidebarEditorProvider>
  );
};

export default ReviewStep;
