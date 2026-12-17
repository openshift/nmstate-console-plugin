import React, { FC, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useImmer } from 'use-immer';

import { k8sCreate } from '@openshift-console/dynamic-plugin-sdk';
import { signal } from '@preact/signals-react';
import PolicyWizard from '@utils/components/PolicyForm/PolicyWizard/PolicyWizard';
import { getInitialPolicy } from '@utils/components/PolicyForm/PolicyWizard/utils/initialState';
import { updateNetworkType } from '@utils/components/PolicyForm/PolicyWizard/utils/utils';
import { getRandomChars, getResourceUrl } from '@utils/helpers';
import { useNMStateTranslation } from '@utils/hooks/useNMStateTranslation';
import useQueryParams from '@utils/hooks/useQueryParams';
import { getOVNLocalnet, isLinuxBridge } from '@utils/resources/policies/selectors';
import {
  NNCP_ABANDONED,
  NNCP_CREATION_FAILED,
  NNCP_CREATION_STARTED,
} from '@utils/telemetry/constants';
import { logCreationFailed, logNMStateEvent, logNNCPCreated } from '@utils/telemetry/telemetry';

import NodeNetworkConfigurationPolicyModel from '../../../../console-models/NodeNetworkConfigurationPolicyModel';

type CreatePolicyDrawerProps = {
  onClose?: () => void;
  onSuccess?: (message: string) => void;
  physicalNetworkName?: string;
  resetPolicyWizard: () => void;
  allowNetworkTypeSelection?: boolean;
};

export const creatingPolicySignal = signal(null);

const CreatePolicyDrawer: FC<CreatePolicyDrawerProps> = ({
  onClose,
  onSuccess,
  physicalNetworkName,
  resetPolicyWizard,
  allowNetworkTypeSelection = true,
}) => {
  const { t } = useNMStateTranslation();
  const initialPolicy = getInitialPolicy(`policy-${getRandomChars(8)}`, physicalNetworkName);
  const params = useQueryParams();
  if (allowNetworkTypeSelection && params.networkType === 'linux-bridge')
    updateNetworkType(initialPolicy, true);
  const [policy, setPolicy] = useImmer(initialPolicy);
  const createAnotherPolicyState = useState<boolean>(false);
  const [createAnotherPolicy] = createAnotherPolicyState;
  const completed = useRef(false);
  const currentStepId = useRef<string | number>('policy-wizard-basicinfo');
  const navigate = useNavigate();

  creatingPolicySignal.value = policy;

  useEffect(() => {
    logNMStateEvent(NNCP_CREATION_STARTED);
  }, []);

  useEffect(() => {
    return () => {
      if (!completed.current) {
        logNMStateEvent(NNCP_ABANDONED, { stepId: currentStepId.current });
      }
    };
  }, []);

  const onSubmit = async () => {
    try {
      const createdPolicy = await k8sCreate({
        model: NodeNetworkConfigurationPolicyModel,
        data: policy,
      });

      completed.current = true;
      logNNCPCreated(createdPolicy);

      creatingPolicySignal.value = null;

      const networkName = getOVNLocalnet(createdPolicy) || createdPolicy.metadata.name;

      if (onSuccess) {
        onSuccess(t('{{name}} created successfully', { name: networkName }));
      }

      if (createAnotherPolicy) resetPolicyWizard();
      const nextPolicyParams = isLinuxBridge(createdPolicy)
        ? 'networkType=linux-bridge'
        : `physicalNetworkName=${encodeURIComponent(networkName)}`;

      navigate(
        createAnotherPolicy
          ? `/node-network-configuration?createPolicy=true&${nextPolicyParams}`
          : getResourceUrl({ model: NodeNetworkConfigurationPolicyModel, resource: createdPolicy }),
      );
    } catch (error) {
      completed.current = true;
      logCreationFailed(NNCP_CREATION_FAILED, error);
      throw error;
    }
  };

  const closeDrawer = () => {
    creatingPolicySignal.value = null;
    onClose();
  };

  return (
    <div className="nmstate-topology__create-policy-wrapper">
      <PolicyWizard
        policy={policy}
        setPolicy={setPolicy}
        createAnotherPolicyState={createAnotherPolicyState}
        onSubmit={onSubmit}
        onClose={closeDrawer}
        allowNetworkTypeSelection={allowNetworkTypeSelection}
        onStepChange={(stepId) => {
          currentStepId.current = stepId;
        }}
      />
    </div>
  );
};

export default CreatePolicyDrawer;
