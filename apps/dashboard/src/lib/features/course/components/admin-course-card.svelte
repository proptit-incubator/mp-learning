<script lang="ts">
  import { resolve } from '$app/paths';
  import { Button } from '@cio/ui/base/button';
  import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
  import { t } from '$lib/utils/functions/translations';
  import type { OrgCourses } from '$features/course/types';
  import CardDropdown from './card-dropdown.svelte';
  import CoursePublishBadge from './course-publish-badge.svelte';
  import { getCourseAccentColor } from '../utils/course-accent';

  interface Props {
    course: OrgCourses[number];
  }

  let { course }: Props = $props();

  const tags = $derived(
    ('tags' in course && Array.isArray(course.tags) ? course.tags : []) as Array<{
      id: string;
      name: string;
      color?: string | null;
    }>
  );
  const primaryTag = $derived(tags[0]);
  const accentColor = $derived(getCourseAccentColor(course.id, primaryTag?.color));
  const exerciseCount = $derived('exerciseCount' in course ? (course.exerciseCount ?? 0) : 0);
  const studentCount = $derived('totalStudents' in course ? (course.totalStudents ?? 0) : 0);
  const courseHref = $derived(resolve(`/courses/${course.id}`, {}));
</script>

<article
  class="group ui:bg-card ui:shadow-card relative flex flex-col overflow-hidden rounded-xl border border-s-4 transition-shadow hover:shadow-lg"
  style:border-inline-start-color={accentColor}
  data-testid="course-card"
>
  <a href={courseHref} class="absolute inset-0 z-0" aria-label={course.title}></a>

  <div
    class="pointer-events-none relative h-28 overflow-hidden"
    style:background-image={`radial-gradient(color-mix(in srgb, ${accentColor} 14%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, ${accentColor} 16%, var(--card)), color-mix(in srgb, ${accentColor} 4%, var(--card)))`}
    style:background-size="12px 12px, auto"
  >
    {#if course.bannerImage}
      <img src={course.bannerImage} alt="" class="absolute inset-0 size-full object-cover" loading="lazy" />
    {:else}
      <GraduationCapIcon
        class="custom absolute top-1/2 right-6 size-12 -translate-y-1/2"
        style={`color: ${accentColor}`}
      />
    {/if}

    {#if primaryTag}
      <span
        class="ui:bg-card/90 ui:text-muted-foreground absolute top-3 left-4 rounded-md px-2 py-0.5 text-xs font-medium"
      >
        {primaryTag.name}
      </span>
    {/if}
  </div>

  <CardDropdown
    id={course.id}
    title={course.title}
    description={course.description}
    isPublished={course.isPublished ?? false}
    slug={course.slug ?? ''}
    {studentCount}
  />

  <div class="pointer-events-none relative flex flex-1 flex-col gap-1.5 px-5 pt-4 pb-5">
    <h3 class="line-clamp-2 text-[15px] leading-snug font-semibold">{course.title}</h3>
    <p class="ui:text-muted-foreground text-xs">
      {$t('courses.course_card.meta', {
        lessons: course.lessonCount ?? 0,
        exercises: exerciseCount,
        students: studentCount
      })}
    </p>
    {#if course.description}
      <p class="ui:text-muted-foreground line-clamp-2 text-sm">{course.description}</p>
    {/if}

    <div class="mt-auto flex items-center justify-between gap-3 pt-4">
      <CoursePublishBadge isPublished={course.isPublished ?? false} />
      <Button href={courseHref} variant="outline" size="sm" class="pointer-events-auto relative">
        {$t('courses.course_card.open_course')}
      </Button>
    </div>
  </div>
</article>
