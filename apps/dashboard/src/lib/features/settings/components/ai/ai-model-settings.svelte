<script lang="ts">
  import * as Field from '@cio/ui/base/field';
  import * as Select from '@cio/ui/base/select';
  import { Switch } from '@cio/ui/base/switch';
  import { AGENT_MODEL_IDS, getModelLabel, type AgentModelId } from '@cio/utils/agent-models';
  import type { TAiPolicy } from '@cio/utils/validation/agent';

  import { t } from '$lib/utils/functions/translations';
  import { buildModelOptions } from '$features/settings/utils/ai-models';

  interface Props {
    policy: TAiPolicy;
    /** Null while the AI tutor settings are still loading. */
    learnerChatEnabled: boolean | null;
    providers: string[];
    disabled?: boolean;
  }

  let { policy = $bindable(), learnerChatEnabled = $bindable(), providers, disabled = false }: Props = $props();

  const adminOptions = $derived(buildModelOptions(AGENT_MODEL_IDS, providers, policy.adminAssistantModel));
  const learnerOptions = $derived(buildModelOptions(AGENT_MODEL_IDS, providers, policy.learnerChatModel));
  const isOff = $derived(disabled || !policy.enabled);
</script>

{#snippet modelSelect(
  id: string,
  value: AgentModelId,
  options: { id: AgentModelId; label: string; available: boolean }[],
  onChange: (value: string) => void,
  isDisabled: boolean
)}
  <Select.Root type="single" {value} onValueChange={onChange} disabled={isDisabled}>
    <Select.Trigger {id} class="w-full sm:w-80" data-testid={id}>{getModelLabel(value)}</Select.Trigger>
    <Select.Content>
      {#each options as option (option.id)}
        <Select.Item value={option.id} disabled={!option.available}>
          {option.label}
          {#if !option.available}
            <span class="ui:text-muted-foreground text-xs">· {$t('settings.ai.models.no_key')}</span>
          {/if}
        </Select.Item>
      {/each}
    </Select.Content>
  </Select.Root>
{/snippet}

<Field.Set>
  <Field.Legend>{$t('settings.ai.models.heading')}</Field.Legend>
  <Field.Description>{$t('settings.ai.models.description')}</Field.Description>

  <Field.Group>
    <Field.Field>
      <Field.Label for="ai-model-admin">{$t('settings.ai.models.admin_assistant')}</Field.Label>
      {@render modelSelect(
        'ai-model-admin',
        policy.adminAssistantModel,
        adminOptions,
        (value) => (policy = { ...policy, adminAssistantModel: value as AgentModelId }),
        isOff
      )}
      <Field.Description>{$t('settings.ai.models.admin_assistant_help')}</Field.Description>
    </Field.Field>

    <Field.Separator />

    <Field.Field orientation="horizontal">
      <Switch
        id="ai-learner-chat-enabled"
        data-testid="ai-learner-chat-enabled"
        checked={learnerChatEnabled ?? false}
        onCheckedChange={(checked) => (learnerChatEnabled = checked)}
        disabled={isOff || learnerChatEnabled === null}
      />
      <Field.Content>
        <Field.Label for="ai-learner-chat-enabled">{$t('settings.ai.models.learner_chat_enabled')}</Field.Label>
        <Field.Description>{$t('settings.ai.models.learner_chat_enabled_help')}</Field.Description>
      </Field.Content>
    </Field.Field>

    <Field.Field>
      <Field.Label for="ai-model-learner">{$t('settings.ai.models.learner_chat')}</Field.Label>
      {@render modelSelect(
        'ai-model-learner',
        policy.learnerChatModel,
        learnerOptions,
        (value) => (policy = { ...policy, learnerChatModel: value as AgentModelId }),
        isOff || learnerChatEnabled === false
      )}
      <Field.Description>{$t('settings.ai.models.learner_chat_help')}</Field.Description>
    </Field.Field>
  </Field.Group>
</Field.Set>
