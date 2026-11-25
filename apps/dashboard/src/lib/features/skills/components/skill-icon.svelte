<script lang="ts">
  import type { TSkillIcon } from '@cio/utils/validation/skills';
  import BadgeDollarSignIcon from '@lucide/svelte/icons/badge-dollar-sign';
  import CalculatorIcon from '@lucide/svelte/icons/calculator';
  import ClockIcon from '@lucide/svelte/icons/clock';
  import DoorOpenIcon from '@lucide/svelte/icons/door-open';
  import EarIcon from '@lucide/svelte/icons/ear';
  import FlameIcon from '@lucide/svelte/icons/flame';
  import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
  import HandshakeIcon from '@lucide/svelte/icons/handshake';
  import HeadsetIcon from '@lucide/svelte/icons/headset';
  import HeartHandshakeIcon from '@lucide/svelte/icons/heart-handshake';
  import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
  import ListChecksIcon from '@lucide/svelte/icons/list-checks';
  import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
  import MessageCircleIcon from '@lucide/svelte/icons/message-circle';
  import MonitorIcon from '@lucide/svelte/icons/monitor';
  import PackageIcon from '@lucide/svelte/icons/package';
  import PenLineIcon from '@lucide/svelte/icons/pen-line';
  import PhoneIcon from '@lucide/svelte/icons/phone';
  import ScaleIcon from '@lucide/svelte/icons/scale';
  import SearchIcon from '@lucide/svelte/icons/search';
  import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
  import SmileIcon from '@lucide/svelte/icons/smile';
  import SparklesIcon from '@lucide/svelte/icons/sparkles';
  import TargetIcon from '@lucide/svelte/icons/target';
  import UsersRoundIcon from '@lucide/svelte/icons/users-round';
  import ZapIcon from '@lucide/svelte/icons/zap';

  type Tone = 'amber' | 'blue' | 'cyan' | 'emerald' | 'fuchsia' | 'green' | 'indigo' | 'orange' | 'pink' | 'purple' | 'red' | 'rose' | 'sky' | 'slate' | 'teal' | 'violet' | 'yellow';

  interface Props {
    /** A `SKILL_ICONS` name; anything else shows the default icon. */
    icon: string | null | undefined;
    size?: number;
    /** Wraps the icon in a tinted square instead of drawing it inline. */
    badge?: boolean;
    class?: string;
  }

  let { icon, size = 16, badge = false, class: className = '' }: Props = $props();

  const TONE_CLASS: Record<Tone, { text: string; badge: string }> = {
    amber: { text: 'text-amber-600 dark:text-amber-300', badge: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
    blue: { text: 'text-blue-600 dark:text-blue-300', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
    cyan: { text: 'text-cyan-600 dark:text-cyan-300', badge: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300' },
    emerald: { text: 'text-emerald-600 dark:text-emerald-300', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
    fuchsia: { text: 'text-fuchsia-600 dark:text-fuchsia-300', badge: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/50 dark:text-fuchsia-300' },
    green: { text: 'text-green-600 dark:text-green-300', badge: 'bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300' },
    indigo: { text: 'text-indigo-600 dark:text-indigo-300', badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300' },
    orange: { text: 'text-orange-600 dark:text-orange-300', badge: 'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300' },
    pink: { text: 'text-pink-600 dark:text-pink-300', badge: 'bg-pink-100 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300' },
    purple: { text: 'text-purple-600 dark:text-purple-300', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300' },
    red: { text: 'text-red-600 dark:text-red-300', badge: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300' },
    rose: { text: 'text-rose-600 dark:text-rose-300', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' },
    sky: { text: 'text-sky-600 dark:text-sky-300', badge: 'bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300' },
    slate: { text: 'text-slate-600 dark:text-slate-300', badge: 'bg-slate-100 text-slate-700 dark:bg-slate-950/50 dark:text-slate-300' },
    teal: { text: 'text-teal-600 dark:text-teal-300', badge: 'bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300' },
    violet: { text: 'text-violet-600 dark:text-violet-300', badge: 'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300' },
    yellow: { text: 'text-yellow-600 dark:text-yellow-300', badge: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-950/50 dark:text-yellow-300' }
  };

  const ICON_TONE: Record<TSkillIcon, Tone> = {
    target: 'slate',
    ear: 'sky',
    'message-circle': 'blue',
    megaphone: 'orange',
    smile: 'amber',
    'heart-handshake': 'rose',
    flame: 'red',
    handshake: 'emerald',
    'door-open': 'violet',
    'badge-dollar-sign': 'green',
    lightbulb: 'yellow',
    search: 'cyan',
    'list-checks': 'teal',
    'shield-check': 'indigo',
    scale: 'purple',
    package: 'orange',
    monitor: 'slate',
    calculator: 'cyan',
    phone: 'green',
    headset: 'blue',
    clock: 'amber',
    zap: 'yellow',
    'pen-line': 'pink',
    'users-round': 'indigo',
    'graduation-cap': 'violet',
    sparkles: 'fuchsia'
  };

  const ICONS: Record<TSkillIcon, typeof TargetIcon> = {
    target: TargetIcon,
    ear: EarIcon,
    'message-circle': MessageCircleIcon,
    megaphone: MegaphoneIcon,
    smile: SmileIcon,
    'heart-handshake': HeartHandshakeIcon,
    flame: FlameIcon,
    handshake: HandshakeIcon,
    'door-open': DoorOpenIcon,
    'badge-dollar-sign': BadgeDollarSignIcon,
    lightbulb: LightbulbIcon,
    search: SearchIcon,
    'list-checks': ListChecksIcon,
    'shield-check': ShieldCheckIcon,
    scale: ScaleIcon,
    package: PackageIcon,
    monitor: MonitorIcon,
    calculator: CalculatorIcon,
    phone: PhoneIcon,
    headset: HeadsetIcon,
    clock: ClockIcon,
    zap: ZapIcon,
    'pen-line': PenLineIcon,
    'users-round': UsersRoundIcon,
    'graduation-cap': GraduationCapIcon,
    sparkles: SparklesIcon
  };

  const Icon = $derived(ICONS[icon as TSkillIcon] ?? TargetIcon);
  const tone = $derived(TONE_CLASS[ICON_TONE[icon as TSkillIcon] ?? 'slate']);
</script>

{#if badge}
  <span
    class="flex shrink-0 items-center justify-center rounded-lg {tone.badge} {className}"
    style="width: {size * 2}px; height: {size * 2}px"
  >
    <Icon {size} class="custom" aria-hidden="true" />
  </span>
{:else}
  <Icon {size} class="custom shrink-0 {tone.text} {className}" aria-hidden="true" />
{/if}
