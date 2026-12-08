// D-day 표시 규칙 (개발계획 5장)과 유통기한 날짜 → 남은 날수 계산(F-02).
// 날짜는 현지 날짜 'YYYY-MM-DD' 문자열로 다룬다(<input type="date">의 값과 같은 형식).

/** "곧 상함" 기준: 남은 날수가 이 값 이하면 임박. 홈·냉장고·알림이 모두 이 값을 쓴다. */
export const EXPIRING_DAYS = 3

export type DdayTone = 'danger' | 'ok' | 'expired'

/** 임박(유통기한 3일 이내)인가. 기한이 지난 것도 포함한다. */
export function isExpiringSoon(daysLeft: number): boolean {
  return daysLeft <= EXPIRING_DAYS
}

/** 배지에 쓸 색상 종류와 문구. 0일은 "오늘까지", 지난 것은 "기한 지남", 나머지는 "D-n". */
export function ddayInfo(daysLeft: number): { tone: DdayTone; label: string } {
  if (daysLeft < 0) return { tone: 'expired', label: '기한 지남' }
  if (daysLeft === 0) return { tone: 'danger', label: '오늘까지' }
  return { tone: isExpiringSoon(daysLeft) ? 'danger' : 'ok', label: `D-${daysLeft}` }
}

/** 홈 임박 카드의 "1일 남음" 문구. 0일은 "오늘까지", 지난 것은 "기한 지남". */
export function remainingLabel(daysLeft: number): string {
  if (daysLeft < 0) return '기한 지남'
  if (daysLeft === 0) return '오늘까지'
  return `${daysLeft}일 남음`
}

const DAY_MS = 86_400_000

/** 현지 날짜를 'YYYY-MM-DD'로 */
export function toDateString(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 기준일에서 n일 뒤의 날짜('YYYY-MM-DD'). 시드 데이터의 "며칠 남음"을 날짜로 바꿀 때 쓴다. */
export function addDays(base: Date, n: number): string {
  return toDateString(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n))
}

/**
 * 유통기한('YYYY-MM-DD')까지 남은 날수. 오늘이 유통기한이면 0, 지났으면 음수.
 * 시각은 무시하고 날짜만 비교한다(서머타임 등으로 하루 길이가 달라도 어긋나지 않게 UTC 날짜로 계산).
 */
export function daysUntil(expiry: string, today: Date = new Date()): number {
  const [y, m, d] = expiry.split('-').map(Number)
  const end = Date.UTC(y, m - 1, d)
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((end - start) / DAY_MS)
}
