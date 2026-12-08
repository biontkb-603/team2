import { describe, expect, test } from 'vitest'
import { addDays, daysUntil, ddayInfo, EXPIRING_DAYS, isExpiringSoon, remainingLabel, toDateString } from './dday'

describe('isExpiringSoon', () => {
  test('3일 이내는 임박(경계 포함)', () => {
    expect(EXPIRING_DAYS).toBe(3)
    expect(isExpiringSoon(3)).toBe(true)
    expect(isExpiringSoon(4)).toBe(false)
  })
  test('오늘과 이미 지난 것도 임박', () => {
    expect(isExpiringSoon(0)).toBe(true)
    expect(isExpiringSoon(-5)).toBe(true)
  })
})

describe('ddayInfo', () => {
  test('D-1~D-3은 빨강', () => {
    expect(ddayInfo(1)).toEqual({ tone: 'danger', label: 'D-1' })
    expect(ddayInfo(3)).toEqual({ tone: 'danger', label: 'D-3' })
  })
  test('D-4 이상은 여유', () => {
    expect(ddayInfo(4)).toEqual({ tone: 'ok', label: 'D-4' })
    expect(ddayInfo(30)).toEqual({ tone: 'ok', label: 'D-30' })
  })
  test('0일은 "오늘까지", 지나면 "기한 지남"', () => {
    expect(ddayInfo(0)).toEqual({ tone: 'danger', label: '오늘까지' })
    expect(ddayInfo(-1)).toEqual({ tone: 'expired', label: '기한 지남' })
  })
})

describe('remainingLabel', () => {
  test('"N일 남음", 0일은 "오늘까지", 지난 것은 "기한 지남"', () => {
    expect(remainingLabel(1)).toBe('1일 남음')
    expect(remainingLabel(3)).toBe('3일 남음')
    expect(remainingLabel(0)).toBe('오늘까지')
    expect(remainingLabel(-2)).toBe('기한 지남')
  })
})

describe('유통기한 날짜 계산 (F-02)', () => {
  const today = new Date(2026, 11, 8, 15, 30) // 2026-12-08 오후 3:30 (시각은 무시되어야 한다)

  test('toDateString은 현지 날짜를 YYYY-MM-DD로', () => {
    expect(toDateString(today)).toBe('2026-12-08')
    expect(toDateString(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  test('addDays는 월·연도를 넘겨 계산한다', () => {
    expect(addDays(today, 0)).toBe('2026-12-08')
    expect(addDays(today, 1)).toBe('2026-12-09')
    expect(addDays(today, 30)).toBe('2027-01-07')
    expect(addDays(new Date(2028, 1, 28), 1)).toBe('2028-02-29') // 윤년
    expect(addDays(today, -1)).toBe('2026-12-07')
  })
  test('daysUntil: 오늘은 0, 내일은 1, 어제는 -1', () => {
    expect(daysUntil('2026-12-08', today)).toBe(0)
    expect(daysUntil('2026-12-09', today)).toBe(1)
    expect(daysUntil('2026-12-07', today)).toBe(-1)
    expect(daysUntil('2027-01-07', today)).toBe(30)
  })
  test('자정 직전·직후도 날짜로만 센다', () => {
    expect(daysUntil('2026-12-09', new Date(2026, 11, 8, 23, 59))).toBe(1)
    expect(daysUntil('2026-12-09', new Date(2026, 11, 9, 0, 0))).toBe(0)
  })
  test('addDays와 daysUntil은 서로 되돌린다(서머타임이 있는 3월·11월 포함)', () => {
    for (const base of [today, new Date(2026, 2, 7), new Date(2026, 10, 1)]) {
      for (const n of [-3, 0, 1, 3, 4, 45, 90]) expect(daysUntil(addDays(base, n), base)).toBe(n)
    }
  })
  test('표시 규칙과 이어서: 남은 날수 3이면 임박, 4면 여유', () => {
    expect(isExpiringSoon(daysUntil(addDays(today, 3), today))).toBe(true)
    expect(isExpiringSoon(daysUntil(addDays(today, 4), today))).toBe(false)
  })
})
