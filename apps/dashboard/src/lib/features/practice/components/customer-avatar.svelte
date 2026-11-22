<script lang="ts">
  import { customerInitial } from '$features/practice/utils/practice-utils';

  interface Props {
    name: string;
    size?: 'sm' | 'md' | 'lg';
  }

  let { name, size = 'md' }: Props = $props();

  const TONES = [
    'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200',
    'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200',
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200',
    'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-200'
  ];

  const sizeClass = $derived(
    size === 'sm' ? 'size-7 text-xs' : size === 'lg' ? 'size-11 text-base' : 'size-10 text-sm'
  );
  const tone = $derived(TONES[[...name].reduce((sum, character) => sum + character.charCodeAt(0), 0) % TONES.length]);
</script>

<span
  class="inline-flex shrink-0 items-center justify-center rounded-full font-semibold {tone} {sizeClass}"
  aria-hidden="true"
>
  {customerInitial(name)}
</span>
