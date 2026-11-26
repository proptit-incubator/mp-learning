import { BaseApiWithErrors, classroomio } from '$lib/utils/services/api';

import type { TAttendancePresentSelection, TAttendanceUpsert } from '@cio/utils/validation/attendance';
import type {
  AttendanceSelectionResult,
  RecordPresentSelectionRequest,
  UpsertAttendanceRequest,
  UpsertAttendanceResponse
} from '../utils/types';
import { ZAttendancePresentSelection, ZAttendanceUpsert } from '@cio/utils/validation/attendance';
import { mapZodErrorsToTranslations } from '$lib/utils/validation';
import { SvelteSet } from 'svelte/reactivity';
import { courseApi } from './course.svelte';
import { get } from 'svelte/store';
import { currentOrg } from '$lib/utils/store/org';
import { profile } from '$lib/utils/store/user';

/**
 * API class for attendance operations
 */
export class AttendanceApi extends BaseApiWithErrors {
  private pending = new SvelteSet<string>();
  private failed = new SvelteSet<string>();
  isRecordingSelection = $state(false);

  private cellKey(courseId: string, studentId: string, lessonId: string) {
    return `${courseId}:${studentId}:${lessonId}`;
  }

  isPending(courseId: string, studentId: string, lessonId: string) {
    return this.pending.has(this.cellKey(courseId, studentId, lessonId));
  }

  hasFailed(courseId: string, studentId: string, lessonId: string) {
    return this.failed.has(this.cellKey(courseId, studentId, lessonId));
  }

  async record(fields: TAttendanceUpsert) {
    const { courseId, studentId, lessonId } = fields;
    const key = this.cellKey(courseId, studentId, lessonId);
    if (
      courseApi.course?.id !== courseId ||
      !courseApi.course.canManageAttendance ||
      this.pending.has(key) ||
      this.isRecordingSelection
    ) return;

    this.pending.add(key);
    this.failed.delete(key);
    try {
      const result = await this.upsert(fields);
      const saved = result?.data;
      if (!saved || saved.courseId !== courseId || saved.studentId !== studentId || saved.lessonId !== lessonId) {
        this.failed.add(key);
        return;
      }

      const course = courseApi.course;
      if (course?.id !== courseId || !course.canManageAttendance) return;

      const index = course.attendance.findIndex((item) => item.studentId === studentId && item.lessonId === lessonId);
      if (index >= 0) {
        course.attendance[index] = saved;
      } else {
        course.attendance = [...course.attendance, saved];
      }
    } finally {
      this.pending.delete(key);
    }
  }

  async recordPresentSelection(courseId: string, fields: TAttendancePresentSelection): Promise<AttendanceSelectionResult> {
    const parsed = ZAttendancePresentSelection.safeParse(fields);
    const organizationId = get(currentOrg).id;
    const profileId = get(profile).id;
    const currentCourse = () =>
      courseApi.course?.id === courseId &&
      courseApi.course.group?.organizationId === organizationId &&
      get(currentOrg).id === organizationId &&
      get(profile).id === profileId &&
      courseApi.course.canManageAttendance
        ? courseApi.course
        : null;
    if (!parsed.success || !organizationId || !currentCourse() || this.isRecordingSelection) return 'failed';

    const { studentIds, lessonId } = parsed.data;
    if (studentIds.some((studentId) => this.isPending(courseId, studentId, lessonId))) return 'failed';

    this.isRecordingSelection = true;
    let outcome: AttendanceSelectionResult = 'failed';
    try {
      const result = await this.execute<RecordPresentSelectionRequest>({
        requestFn: () =>
          classroomio.course[':courseId'].attendance['present-selection'].$post(
            { param: { courseId }, json: parsed.data },
            { headers: { 'cio-org-id': organizationId } }
          ),
        logContext: 'recording selected attendance',
        onError: (error) => {
          if (typeof error === 'object' && error && 'code' in error && error.code === 'CONFLICT') outcome = 'conflict';
        }
      });
      const saved = result?.data;
      const savedIds = new Set(saved?.map((row) => row.studentId));
      if (
        saved?.length === studentIds.length &&
        studentIds.every((studentId) => savedIds.has(studentId)) &&
        saved.every((row) => row.courseId === courseId && row.lessonId === lessonId && row.isPresent === true)
      ) {
        const course = currentCourse();
        if (course) {
          course.attendance = [
            ...course.attendance.filter((row) => row.lessonId !== lessonId || !savedIds.has(row.studentId)),
            ...saved
          ];
        }
        outcome = 'saved';
      }

      if (currentCourse()) await courseApi.get(courseId);

      return outcome;
    } finally {
      this.isRecordingSelection = false;
    }
  }

  /**
   * Creates or updates an attendance record
   */
  async upsert(fields: TAttendanceUpsert): Promise<UpsertAttendanceResponse | undefined> {
    const result = ZAttendanceUpsert.safeParse(fields);
    if (!result.success) {
      this.errors = mapZodErrorsToTranslations(result.error, 'attendance');
      return undefined;
    }

    return await this.execute<UpsertAttendanceRequest>({
      requestFn: () =>
        classroomio.course[':courseId'].attendance.$post({
          param: { courseId: fields.courseId },
          json: result.data
        }),
      logContext: 'upserting attendance'
    });
  }

  /**
   * Updates an attendance record
   * NOTE: Use upsert() instead - no separate update route exists
   */
  async update(fields: TAttendanceUpsert) {
    // Use upsert since there's no separate update route
    return this.upsert(fields);
  }
}

export const attendanceApi = /* @__PURE__ */ new AttendanceApi();
