<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import * as Page from '@cio/ui/base/page';
  import { Button } from '@cio/ui/base/button';
  import { Textarea } from '@cio/ui/base/textarea';
  import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
  import BookOpenIcon from '@lucide/svelte/icons/book-open';
  import LockKeyholeIcon from '@lucide/svelte/icons/lock-keyhole';
  import MessageSquareIcon from '@lucide/svelte/icons/message-square';
  import PhoneCallIcon from '@lucide/svelte/icons/phone-call';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import TargetIcon from '@lucide/svelte/icons/target';
  import MicIcon from '@lucide/svelte/icons/mic';
  import SquareIcon from '@lucide/svelte/icons/square';
  import Volume2Icon from '@lucide/svelte/icons/volume-2';
  import { MicCapture } from '$features/practice/audio/mic-capture';
  import { PcmPlayer } from '$features/practice/audio/pcm-player';
  import { skillsApi } from '$features/skills/api/skills.svelte';
  import { snackbar } from '$features/ui/snackbar/store';
  import { selectedLocale, supportedLocale, t } from '$lib/utils/functions/translations';
  import { CoachApi } from '../api/coach.svelte';
  import type { CoachMessage, CoachTurnInput } from '../utils/types';

  let { skillId, callId }: { skillId: string | null; callId: string | null } = $props();
  const api = new CoachApi();
  const prompts = [
    { key: 'prepare', icon: TargetIcon },
    { key: 'rehearse', icon: PhoneCallIcon },
    { key: 'next', icon: BookOpenIcon }
  ];
  let draft = $state('');
  let messages = $state<CoachMessage[]>([]);
  const coachName = $derived(messages.findLast((message) => message.role === 'assistant')?.reply.coachName);
  let failed = $state(false);
  let bottom: HTMLDivElement;
  let request: AbortController | undefined;
  let sequence = 0;
  let voicePhase = $state<'idle' | 'starting' | 'recording'>('idle');
  let voiceFailed = $state(false);
  let voiceReply = $state(false);
  let pendingSkill = $state<string | null>(null);
  let savedSkills = $state<string[]>([]);
  let audioContext: AudioContext | undefined;
  let microphone: MicCapture | undefined;
  let player: PcmPlayer | undefined;
  let recordingTimeout: ReturnType<typeof setTimeout> | undefined;
  let audioChunks: Uint8Array[] = [];
  let disposed = false;

  onDestroy(() => {
    disposed = true;
    request?.abort();
    stopCapture();
    player?.stop();
    void audioContext?.close();
  });

  function stopCapture() {
    clearTimeout(recordingTimeout);
    microphone?.stop();
    voicePhase = 'idle';
  }

  async function toggleMicrophone() {
    if (voicePhase === 'recording') {
      await submitAudio();
      return;
    }

    voicePhase = 'starting';
    voiceFailed = false;
    audioChunks = [];
    try {
      audioContext ??= new AudioContext();
      await audioContext.resume();
      player?.stop();
      const capture = new MicCapture(audioContext, 16_000, (samples) => {
        if (audioChunks.length < 79) audioChunks.push(new Uint8Array(samples.buffer));
      });
      microphone = capture;
      await capture.start();
      if (disposed || microphone !== capture) {
        capture.stop();
        return;
      }

      voicePhase = 'recording';
      recordingTimeout = setTimeout(() => void submitAudio(), 8000);
    } catch {
      stopCapture();
      voiceFailed = true;
    }
  }

  async function submitAudio() {
    stopCapture();
    const clip = audioChunks.map((chunk) => String.fromCharCode(...chunk)).join('');
    audioChunks = [];
    if (!clip) {
      voiceFailed = true;
      return;
    }

    const controller = new AbortController();
    request = controller;
    const text = await api.transcribe(btoa(clip), controller.signal);
    if (controller.signal.aborted) return;

    voiceFailed = !text;
    if (text) {
      draft = text;
      voiceReply = true;
    }
  }

  async function playAudio(message: Extract<CoachMessage, { role: 'assistant' }>) {
    const audio = message.reply.audio;
    if (!audio) return;

    try {
      audioContext ??= new AudioContext();
      await audioContext.resume();
      player ??= new PcmPlayer(audioContext, () => undefined);
      const bytes = Uint8Array.from(atob(audio.pcm), (character) => character.charCodeAt(0));
      player.stop();
      player.enqueue(message.id, audio.sampleRate, new Int16Array(bytes.buffer));
    } catch {
      voiceFailed = true;
    }
  }

  async function saveSkill(skill: string) {
    if (pendingSkill || savedSkills.includes(skill)) return;

    pendingSkill = skill;
    const result = await skillsApi.setPersonalPlanItem(skill, true);
    if (disposed) return;

    pendingSkill = null;
    if (result.plan) {
      savedSkills = [...savedSkills, skill];
      snackbar.success('skills.plan.added');
    } else {
      snackbar.error(result.errorKey);
    }
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || api.isLoading || voicePhase !== 'idle') return;

    const history = messages.slice(-8).map(({ role, text }) => ({ role, content: text.slice(0, 3000) }));
    const locale = supportedLocale($selectedLocale);
    const input: CoachTurnInput = { text: trimmed, history, locale, voice: voiceReply };
    if (skillId) input.skillId = skillId;
    if (callId) input.callId = callId;

    failed = false;
    const controller = new AbortController();
    request = controller;
    messages = [...messages, { id: ++sequence, role: 'user', text: trimmed }];
    draft = '';
    const result = await api.send(input, controller.signal);
    if (controller.signal.aborted) return;

    if (!result) {
      messages = messages.slice(0, -1);
      draft = trimmed;
      failed = true;
      return;
    }

    messages = [...messages, { id: ++sequence, role: 'assistant', text: result.text, reply: result }];
    voiceReply = false;
    await tick();
    bottom?.scrollIntoView({ block: 'nearest' });
  }

  function clear() {
    request?.abort();
    stopCapture();
    microphone = undefined;
    player?.stop();
    audioChunks = [];
    voiceReply = false;
    voiceFailed = false;
    messages = [];
    draft = '';
    failed = false;
  }
</script>

<Page.Root class="mx-auto w-full max-w-6xl">
  <Page.Header>
    <Page.HeaderContent>
      <Page.Title>{$t('learning_coach.title')}</Page.Title>
      <Page.Subtitle>{$t('learning_coach.subtitle')}</Page.Subtitle>
    </Page.HeaderContent>
    <Button href="/lms/skills" variant="outline" size="sm">
      <TargetIcon />{$t('skills.my.title')}
    </Button>
  </Page.Header>
  <Page.Body>
    {#snippet child()}
      <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <section class="ui:bg-card overflow-hidden rounded-2xl border">
          <div class="ui:bg-muted/35 flex items-center gap-3 border-b px-5 py-4">
            <span class="ui:bg-primary/12 ui:text-primary grid size-10 shrink-0 place-items-center rounded-xl">
              <SparklesIcon class="size-5" aria-hidden="true" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 class="text-sm font-semibold">{coachName || $t('learning_coach.session')}</h2>
              <p class="ui:text-muted-foreground text-xs">
                {$t(
                  callId
                    ? 'learning_coach.call_context'
                    : skillId
                      ? 'learning_coach.skill_context'
                      : 'learning_coach.role_context'
                )}
              </p>
            </div>
            {#if messages.length}
              <Button variant="ghost" size="sm" onclick={clear}>{$t('learning_coach.clear')}</Button>
            {/if}
          </div>
          <div
            class="min-h-[21rem] px-4 py-5 md:px-6"
            role="log"
            aria-live="polite"
            aria-label={$t('learning_coach.session')}
          >
            {#if !messages.length}
              <div class="mx-auto flex max-w-md flex-col items-center py-10 text-center">
                <MessageSquareIcon class="ui:text-primary mb-4 size-7" aria-hidden="true" />
                <h3 class="text-lg font-semibold">{$t('learning_coach.start_title')}</h3>
                <p class="ui:text-muted-foreground mt-2 text-sm leading-relaxed">{$t('learning_coach.start_hint')}</p>
              </div>
            {/if}
            <div class="flex flex-col gap-4">
              {#each messages as message (message.id)}
                {#if message.role === 'user'}
                  <p
                    class="ui:bg-primary ui:text-primary-foreground max-w-[86%] self-end rounded-2xl rounded-br-sm px-4 py-3 text-sm whitespace-pre-wrap"
                  >
                    {message.text}
                  </p>
                {:else}
                  <div class="ui:bg-muted/60 max-w-[92%] self-start rounded-2xl rounded-bl-sm px-4 py-3">
                    <p class="text-sm leading-relaxed whitespace-pre-wrap">{message.text}</p>
                    {#if message.reply.audio}
                      {@const voicedMessage = message}
                      <Button variant="secondary" size="sm" class="mt-2" onclick={() => playAudio(voicedMessage)}>
                        <Volume2Icon />{$t('learning_coach.listen')}
                      </Button>
                    {/if}
                    {#if message.reply.sources.length}
                      <ul class="mt-3 flex flex-wrap gap-2" aria-label={$t('learning_coach.sources')}>
                        {#each message.reply.sources as source (source.id)}
                          <li>
                            <a
                              class="ui:text-primary text-xs underline underline-offset-4"
                              href={`/lms/explore/${source.id}`}>{source.title}</a
                            >
                          </li>
                        {/each}
                      </ul>
                    {/if}
                    {#if message.reply.practiceSkillId}
                      {@const practiceSkill = message.reply.practiceSkillId}
                      <div class="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" href={`/lms/practice?skill=${practiceSkill}`}>
                          <PhoneCallIcon />{$t('learning_coach.find_practice')}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={pendingSkill !== null || savedSkills.includes(practiceSkill)}
                          loading={pendingSkill === practiceSkill}
                          onclick={() => saveSkill(practiceSkill)}
                        >
                          {$t(savedSkills.includes(practiceSkill) ? 'skills.plan.in_plan' : 'skills.plan.add')}
                        </Button>
                      </div>
                    {/if}
                  </div>
                {/if}
              {/each}
              {#if api.isLoading}
                <p class="ui:text-muted-foreground animate-pulse text-sm">{$t('learning_coach.thinking')}</p>
              {/if}
              <div bind:this={bottom}></div>
            </div>
          </div>
          <form
            class="space-y-2 border-t p-4"
            onsubmit={(event) => {
              event.preventDefault();
              void send(draft);
            }}
          >
            {#if failed}
              <p class="ui:text-destructive text-sm" role="alert">{$t('learning_coach.failed')}</p>
            {/if}
            {#if voiceFailed}
              <p class="ui:text-destructive text-sm" role="alert">{$t('learning_coach.voice_failed')}</p>
            {:else if voicePhase === 'recording'}
              <p class="ui:text-muted-foreground text-sm" role="status">{$t('learning_coach.recording')}</p>
            {/if}
            <div class="flex items-end gap-2">
              <Textarea
                bind:value={draft}
                rows={2}
                maxlength={2000}
                class="min-h-11 flex-1 resize-y"
                placeholder={$t('learning_coach.placeholder')}
                aria-label={$t('learning_coach.placeholder')}
              />
              {#if supportedLocale($selectedLocale) === 'vi'}
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  class="size-11 shrink-0"
                  disabled={api.isLoading || voicePhase === 'starting'}
                  aria-label={$t(
                    voicePhase === 'recording' ? 'learning_coach.stop_recording' : 'learning_coach.start_recording'
                  )}
                  onclick={toggleMicrophone}
                >
                  {#if voicePhase === 'recording'}<SquareIcon />{:else}<MicIcon />{/if}
                </Button>
              {/if}
              <Button
                type="submit"
                size="icon"
                variant="secondary"
                class="size-11 shrink-0"
                disabled={!draft.trim() || api.isLoading || voicePhase !== 'idle'}
                aria-label={$t('learning_coach.send')}
              >
                <ArrowUpIcon />
              </Button>
            </div>
          </form>
        </section>
        <aside class="space-y-4">
          <section class="ui:bg-card space-y-2 rounded-2xl border p-4">
            <h2 class="mb-3 text-sm font-semibold">{$t('learning_coach.actions')}</h2>
            {#each prompts as { key, icon: Icon } (key)}
              <Button
                size="sm"
                variant="outline"
                class="h-auto min-h-10 w-full justify-start text-left whitespace-normal"
                disabled={api.isLoading || voicePhase !== 'idle'}
                onclick={() => send($t(`learning_coach.prompts.${key}`))}
              >
                <Icon class="ui:text-primary size-4 shrink-0" />{$t(`learning_coach.actions_${key}`)}
              </Button>
            {/each}
          </section>
          <p class="ui:text-muted-foreground flex items-start gap-2 px-1 text-xs leading-relaxed">
            <LockKeyholeIcon class="mt-0.5 size-4 shrink-0" />{$t('learning_coach.privacy')}
          </p>
        </aside>
      </div>
    {/snippet}
  </Page.Body>
</Page.Root>
