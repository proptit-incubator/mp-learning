<script lang="ts">
  import { Switch } from '@cio/ui/base/switch';

  import { currentOrg } from '$lib/utils/store/org';
  import { t } from '$lib/utils/functions/translations';
  import { orgApi } from '$features/org/api/org.svelte';
  import { officeApi } from '$features/office/api/office.svelte';
  import OfficeAdminReport from '$features/office/components/office-admin-report.svelte';
  import { handleOpenWidget } from '$features/ui/course-landing-page/store';
  import { Button } from '@cio/ui/base/button';
  import { Input } from '@cio/ui/base/input';
  import * as Select from '@cio/ui/base/select';
  import type { TLocale } from '@cio/db/types';
  import { LANGUAGES } from '$lib/utils/constants/translation';

  import { AttentionHighlight, UploadWidget, UnsavedChanges } from '$features/ui';
  import * as Field from '@cio/ui/base/field';

  interface Props {
    hasUnsavedChanges?: boolean;
  }

  let { hasUnsavedChanges = $bindable(false) }: Props = $props();

  let widgetKey = $state('');
  let customization = $state($state.snapshot($currentOrg.customization));
  let savedCustomizationSnapshot = $state('');
  let capturedOrgId = $state('');
  let languageLocale = $state<TLocale>('en');
  let languageEnforced = $state(false);
  let officeEnabled = $state(false);

  function widgetControl(key: string) {
    widgetKey = key;
    $handleOpenWidget.open = true;
  }

  function captureCustomizationSnapshot() {
    savedCustomizationSnapshot = JSON.stringify({
      customization,
      language: { locale: languageLocale, enforced: languageEnforced },
      officeEnabled
    });
  }

  $effect(() => {
    const organizationId = $currentOrg?.id;
    if (!organizationId || organizationId === capturedOrgId) return;

    capturedOrgId = organizationId;
    customization = $state.snapshot($currentOrg.customization);
    languageLocale = $currentOrg.settings?.language?.locale ?? 'en';
    languageEnforced = $currentOrg.settings?.language?.enforced ?? false;
    officeEnabled = $currentOrg.settings?.office?.enabled === true;
    savedCustomizationSnapshot = '';
    captureCustomizationSnapshot();
  });

  $effect(() => {
    if (!$currentOrg?.id || !savedCustomizationSnapshot) return;

    hasUnsavedChanges =
      JSON.stringify({
        customization,
        language: { locale: languageLocale, enforced: languageEnforced },
        officeEnabled
      }) !== savedCustomizationSnapshot;
  });

  export async function handleSave() {
    await orgApi.update($currentOrg.id, {
      customization,
      settings: {
        language: { locale: languageLocale, enforced: languageEnforced }
      }
    });

    const isOfficeSaved = await saveOfficeSetting();

    if (orgApi.success && isOfficeSaved) {
      captureCustomizationSnapshot();
      hasUnsavedChanges = false;
    }
  }

  async function saveOfficeSetting(): Promise<boolean> {
    const wasEnabled = $currentOrg.settings?.office?.enabled === true;
    if (wasEnabled === officeEnabled) return true;
    if (!(await officeApi.updateSettings(officeEnabled)) || !officeApi.settings) return false;

    const office = officeApi.settings;
    currentOrg.update((org) => ({ ...org, settings: { ...org.settings, office } }));

    return true;
  }

  export function handleDiscard() {
    if (!savedCustomizationSnapshot) return;

    const savedSettings = JSON.parse(savedCustomizationSnapshot);
    customization = savedSettings.customization;
    languageLocale = savedSettings.language.locale;
    languageEnforced = savedSettings.language.enforced;
    officeEnabled = savedSettings.officeEnabled;
    hasUnsavedChanges = false;
  }
</script>

<UnsavedChanges bind:hasUnsavedChanges />

<Field.Group class="w-full max-w-md! px-2">
  <AttentionHighlight id="language-settings" scrollBlock="center">
    <Field.Set>
      <Field.Legend>{$t('components.settings.customize_lms.language.title')}</Field.Legend>
      <Field.Description>{$t('components.settings.customize_lms.language.description')}</Field.Description>
      <Field.Group>
        <Field.Field>
          <Field.Label>{$t('components.settings.customize_lms.language.default_language')}</Field.Label>
          <Select.Root type="single" bind:value={languageLocale}>
            <Select.Trigger class="w-full">
              {LANGUAGES.find((language) => language.id === languageLocale)?.text}
            </Select.Trigger>
            <Select.Content>
              {#each LANGUAGES as language (language.id)}
                <Select.Item value={language.id}>{language.text}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </Field.Field>
        <Field.Field orientation="horizontal">
          <Switch
            bind:checked={languageEnforced}
            aria-label={$t('components.settings.customize_lms.language.enforce')}
          />
          <Field.Label>{$t('components.settings.customize_lms.language.enforce')}</Field.Label>
        </Field.Field>
      </Field.Group>
    </Field.Set>
  </AttentionHighlight>

  <Field.Separator />

  <Field.Set>
    <Field.Legend>{$t('office.admin.title')}</Field.Legend>
    <Field.Description>{$t('office.admin.description')}</Field.Description>
    <Field.Group>
      <Field.Field orientation="horizontal">
        <Switch bind:checked={officeEnabled} data-testid="office-admin-toggle" aria-label={$t('office.admin.toggle')} />
        <Field.Label>{$t('office.admin.toggle')}</Field.Label>
      </Field.Field>
      {#if $currentOrg.settings?.office?.enabled}
        <OfficeAdminReport />
      {/if}
    </Field.Group>
  </Field.Set>

  <Field.Separator />

  <Field.Set>
    <Field.Legend>{$t('components.settings.customize_lms.dashboard.title')}</Field.Legend>
    <Field.Group>
      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.dashboard.community')}</Field.Label>
        <Switch
          bind:checked={customization.dashboard.community}
          aria-label={$t('components.settings.customize_lms.dashboard.community')}
        />
        <Field.Description class="text-sm">
          {customization.dashboard.community
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>

      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.dashboard.exercises')}</Field.Label>
        <Switch
          bind:checked={customization.dashboard.exercise}
          aria-label={$t('components.settings.customize_lms.dashboard.exercises')}
        />
        <Field.Description class="text-sm">
          {customization.dashboard.exercise
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>

      <Field.Field>
        <Field.Label>{$t('components.settings.customize_lms.dashboard.banner_image')}</Field.Label>
        <Button variant="outline" onclick={() => widgetControl('banner-image')}>
          {$t('components.settings.customize_lms.dashboard.banner_image_btn')}
        </Button>
        {#if customization.dashboard.bannerImage}
          <img
            alt={$t('components.settings.customize_lms.dashboard.banner_image')}
            src={customization.dashboard.bannerImage}
            class="mt-2 w-full rounded-md"
          />
        {/if}
        {#if $handleOpenWidget.open && widgetKey === 'banner-image'}
          <UploadWidget bind:imageURL={customization.dashboard.bannerImage} />
        {/if}
      </Field.Field>

      <Field.Field>
        <Field.Label>{$t('components.settings.customize_lms.dashboard.banner_text')}</Field.Label>
        <Input
          placeholder={$t('components.settings.customize_lms.dashboard.banner_text_placeholder')}
          bind:value={customization.dashboard.bannerText}
        />
      </Field.Field>
    </Field.Group>
  </Field.Set>

  <Field.Separator />

  <Field.Set>
    <Field.Legend>{$t('components.settings.customize_lms.course.title')}</Field.Legend>
    <Field.Group>
      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.course.newsfeed')}</Field.Label>
        <Switch
          bind:checked={customization.course.newsfeed}
          aria-label={$t('components.settings.customize_lms.course.newsfeed')}
        />
        <Field.Description class="text-gray-600">
          {customization.course.newsfeed
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>

      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.course.grading')}</Field.Label>
        <Switch
          bind:checked={customization.course.grading}
          aria-label={$t('components.settings.customize_lms.course.grading')}
        />
        <Field.Description class="text-gray-600">
          {customization.course.grading
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>
    </Field.Group>
  </Field.Set>

  <Field.Separator />

  <Field.Set>
    <Field.Legend>{$t('components.settings.customize_lms.apps.title')}</Field.Legend>
    <Field.Group>
      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.apps.poll')}</Field.Label>
        <Switch bind:checked={customization.apps.poll} aria-label={$t('components.settings.customize_lms.apps.poll')} />
        <Field.Description class="text-gray-600">
          {customization.apps.poll
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>
      <Field.Field orientation="horizontal">
        <Field.Label>{$t('components.settings.customize_lms.apps.live_comment')}</Field.Label>
        <Switch
          bind:checked={customization.apps.comments}
          aria-label={$t('components.settings.customize_lms.apps.live_comment')}
        />
        <Field.Description class="text-gray-600">
          {customization.apps.comments
            ? $t('components.settings.customize_lms.enabled')
            : $t('components.settings.customize_lms.disabled')}
        </Field.Description>
      </Field.Field>
    </Field.Group>
  </Field.Set>
</Field.Group>
