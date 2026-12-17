import React, { FC, useState } from 'react';
import { Updater } from 'use-immer';

import { V1NodeNetworkConfigurationPolicy } from '@kubevirt-ui-ext/kubevirt-api/nmstate';
import {
  Form,
  FormGroup,
  Stack,
  StackItem,
  TextInput,
  Title,
  ValidatedOptions,
} from '@patternfly/react-core';
import FormGroupHelperText from '@utils/components/FormGroupHelperText/FormGroupHelperText';
import TextWithHelpIcon from '@utils/components/HelpTextIcon/TextWithHelpIcon';
import { validateMTU } from '@utils/components/PolicyForm/PolicyWizard/steps/SettingsStep/utils/utils';
import useBridgeNameValidation from '@utils/components/PolicyForm/PolicyWizard/utils/hooks/useBridgeNameValidation';
import useInheritedMTU from '@utils/components/PolicyForm/PolicyWizard/utils/hooks/useInheritedMTU/useInheritedMTU';
import { updateBridgeName } from '@utils/components/PolicyForm/PolicyWizard/utils/utils';
import { useNMStateTranslation } from '@utils/hooks/useNMStateTranslation';
import {
  getBridgeInterface,
  getBridgeManagementInterface,
  getInterfaceName,
  getMTU,
} from '@utils/resources/policies/selectors';

import { DEFAULT_MTU } from './utils/constants';

import './SettingsStep.scss';

type ConfigurationStepProps = {
  policy: V1NodeNetworkConfigurationPolicy;
  setPolicy: Updater<V1NodeNetworkConfigurationPolicy>;
};

const SettingsStep: FC<ConfigurationStepProps> = ({ policy, setPolicy }) => {
  const { t } = useNMStateTranslation();
  const [mtuValidationMessage, setMTUValidationMessage] = useState<string>('');
  const validateName = useBridgeNameValidation(policy);
  const nameValidationMessage = validateName(getInterfaceName(policy));
  const inheritedMTU = useInheritedMTU(policy);

  const currentMTU = getMTU(policy);
  const mtuPlaceholder = (inheritedMTU ?? DEFAULT_MTU).toString();
  const mtuValidation = mtuValidationMessage ? ValidatedOptions.error : ValidatedOptions.default;
  const nameValidation = nameValidationMessage ? ValidatedOptions.error : ValidatedOptions.default;

  const handleMTUChange = (newMTU: string) => {
    setPolicy((draftPolicy) => {
      const iface = getBridgeManagementInterface(draftPolicy) || getBridgeInterface(draftPolicy);
      iface.mtu = newMTU;
    });
    setMTUValidationMessage(validateMTU(newMTU, t));
  };

  const handleBridgeNameChange = (newBridgeName: string) => {
    setPolicy((draftPolicy) => {
      updateBridgeName(draftPolicy, newBridgeName);
    });
  };

  return (
    <Form className="settings-step">
      <Title headingLevel="h3">{t('Settings')}</Title>
      <Stack hasGutter>
        <StackItem className="pf-v6-u-mb-md">
          {t('Configure the core settings for your new network bridge.')}
        </StackItem>
        <StackItem>
          <FormGroup label={t('Bridge name')} isRequired fieldId="bridge-name-group">
            <TextInput
              isRequired
              type="text"
              id="bridge-name"
              name="bridge-name"
              validated={nameValidation}
              value={getInterfaceName(policy) ?? ''}
              onChange={(_, newBridgeName) => handleBridgeNameChange(newBridgeName)}
            />
            <FormGroupHelperText showOnError validated={nameValidation}>
              {nameValidationMessage}
            </FormGroupHelperText>
          </FormGroup>
        </StackItem>
        <StackItem>
          <FormGroup
            label={
              <TextWithHelpIcon
                helpBodyContent={t(
                  'The largest size of a data packet, in bytes, that can be transmitted across this network. It is critical that the entire underlying physical network infrastructure also supports the same or larger MTU size to avoid packet fragmentation and connectivity issues.',
                )}
                helpHeaderContent={t('MTU')}
                text={t('MTU')}
              />
            }
            fieldId="mtu-group"
          >
            <TextInput
              type="number"
              id="mtu"
              name="mtu"
              placeholder={mtuPlaceholder}
              validated={mtuValidation}
              value={currentMTU ?? ''}
              onChange={(_, newMTU) => handleMTUChange(newMTU)}
            />
            <FormGroupHelperText showOnError validated={mtuValidation}>
              {mtuValidationMessage}
            </FormGroupHelperText>
          </FormGroup>
        </StackItem>
      </Stack>
    </Form>
  );
};

export default SettingsStep;
