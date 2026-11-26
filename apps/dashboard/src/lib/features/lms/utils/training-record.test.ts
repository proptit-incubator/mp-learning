import { describe, expect, it } from 'vitest';
import {
  filterTrainingRecord,
  getTrainingRecordFilterOptions,
  selectTrainingRecordScope,
  toTrainingRecordCsv,
  trainingRecordCalendarDate
} from './training-record';
import { normalizeLearningSearch } from './learning-overview';
import type { TrainingRecordRow } from './types';

const completionDate = '2026-05-02T08:00:00.000Z';
const earnedDate = '2026-05-03T08:00:00.000Z';

function row(id: string, overrides: Partial<TrainingRecordRow> = {}): TrainingRecordRow {
  return {
    id,
    title: id,
    category: 'coursework',
    status: 'completed',
    date: null,
    history: null,
    href: null,
    ...overrides
  };
}

describe('training record', () => {
  it('selects separate current and historical evidence in server order', () => {
    const current = [
      row('legacy', { category: 'certificate', status: 'legacy', date: earnedDate }),
      row('completed', { date: completionDate }),
      row('waived', { status: 'waived' })
    ];
    const history = [
      row('renewed', { status: 'superseded', history: 'past', date: completionDate }),
      row('archived', { category: 'certificate', status: 'revoked', history: 'unavailable', date: earnedDate })
    ];
    expect(selectTrainingRecordScope([...current, ...history], 'current')).toEqual(current);
    expect(selectTrainingRecordScope([...current, ...history], 'history')).toEqual(history);
    expect(getTrainingRecordFilterOptions(history).statuses).toEqual(['revoked', 'superseded']);
    expect(toTrainingRecordCsv(history, (key) => key.split('.').at(-1)!)).toContain('"revoked — unavailable"');
  });

  it('normalizes Vietnamese titles including Đ, đ, decomposed accents, case and surrounding whitespace', () => {
    expect(normalizeLearningSearch('  ĐÀO tạo đón khách  ')).toBe('dao tao don khach');
    expect(normalizeLearningSearch('Đào tạo'.normalize('NFD'))).toBe('dao tao');
    expect(normalizeLearningSearch(' \t ')).toBe('');
  });

  it('combines category, title, status and Vietnam calendar year with stable options from the full record', () => {
    const rows = [
      row('certificate-new', {
        title: 'Đào tạo đón khách',
        category: 'certificate',
        status: 'issued',
        date: '2026-01-02 00:00:00+07'
      }),
      row('coursework-new', { title: 'Đào tạo đón khách', date: '2025-12-31T17:00:00Z' }),
      row('coursework-old', {
        title: 'Đào tạo tư vấn',
        date: '2025-12-31T16:59:59Z'
      }),
      row('coursework-waived', { title: 'Đào tạo khác', status: 'waived' }),
      row('coursework-invalid', { title: 'Đào tạo khác', date: '2027-02-30' })
    ];

    expect(getTrainingRecordFilterOptions(rows)).toEqual({
      statuses: ['completed', 'waived', 'issued'],
      years: ['2026', '2025']
    });
    expect(filterTrainingRecord(rows, 'all', { search: ' DAO TAO ', year: '2026' }).map((row) => row.id)).toEqual([
      'certificate-new', 'coursework-new'
    ]);
    expect(filterTrainingRecord(rows, 'coursework', { search: 'ĐÓN KHÁCH', status: 'completed', year: '2026' }).map((row) => row.id)).toEqual(['coursework-new']);
    expect(filterTrainingRecord(rows, 'certificate', { status: 'completed' })).toEqual([]);
    expect(filterTrainingRecord(rows, 'all', { status: 'waived', year: '2026' })).toEqual([]);
    expect(filterTrainingRecord(rows, 'all', { search: ' ', status: 'all', year: 'all' })).toEqual(rows);
    expect(trainingRecordCalendarDate(rows.find((row) => row.id === 'coursework-invalid')!.date)).toBe('');
  });

  it('uses ISO calendar dates in Vietnam and leaves invalid or missing dates blank', () => {
    expect(trainingRecordCalendarDate('2025-12-31T17:00:00Z')).toBe('2026-01-01');
    expect(trainingRecordCalendarDate('2025-12-31T16:59:59Z')).toBe('2025-12-31');
    expect(trainingRecordCalendarDate('2026-02-28')).toBe('2026-02-28');
    for (const invalid of [null, '', 'invalid', '0', '2026-02-30', '2026-12-31T23:00:00', '2027-02-29T00:00:00Z']) {
      expect(trainingRecordCalendarDate(invalid)).toBe('');
    }
  });

  it('serializes only the localized four columns in display order with BOM, CRLF and escaped multiline text', () => {
    const rows = [
      row('private-id', {
        title: 'Đào tạo "CSKH", nâng cao\nBuổi 2',
        date: '2025-12-31T17:00:00Z'
      }),
      row('waiver-id', { title: 'Tư vấn', status: 'waived' })
    ];
    const labels: Record<string, string> = {
      'training_record.csv.category': 'Loại kết quả',
      'training_record.csv.title': 'Tên khóa học',
      'training_record.csv.status': 'Trạng thái',
      'training_record.csv.date': 'Ngày ghi nhận',
      'training_record.categories.coursework': 'Khóa học',
      'training_record.status.completed': 'Hoàn thành',
      'training_record.status.waived': 'Được miễn'
    };
    expect(toTrainingRecordCsv(rows, (key) => labels[key])).toBe(
      '\ufeff"Loại kết quả","Tên khóa học","Trạng thái","Ngày ghi nhận"\r\n' +
      '"Khóa học","Đào tạo ""CSKH"", nâng cao\nBuổi 2","Hoàn thành","2026-01-01"\r\n' +
      '"Khóa học","Tư vấn","Được miễn",""\r\n'
    );
  });

  it.each([
    '=1+1', '+1', '-1', '@SUM(A1)', '\ttext', '\rtext', '\ntext',
    '  =1', '\u00a0+1', '\u0001-1', '\u200b@SUM(A1)', ' \ttext', '\ufeff=1', '＝1'
  ])('neutralizes a dangerous leading spreadsheet cell: %j', (title) => {
    const csv = toTrainingRecordCsv([row('private', { title, href: '/private' })], (key) => key.split('.').at(-1)!);
    expect(csv).toBe(`\ufeff"category","title","status","date"\r\n"coursework","'${title}","completed",""\r\n`);
  });
});
