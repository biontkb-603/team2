// 앱 전체에서 쓰는 데이터 모양. 시드 데이터·저장소(F-01)·화면이 모두 이 타입을 쓴다.

export type StoragePlace = '냉장' | '냉동' | '실온'

export type Ingredient = {
  id: string
  name: string
  amount: number
  /** 단, 모, L, 구, 개, 팩, g 등 시안에 나온 단위 그대로 */
  unit: string
  place: StoragePlace
  /** 유통기한까지 남은 날수. mock에서는 고정 값(시드), 저장소(lib/storage.ts)는 유통기한 날짜에서 오늘 기준으로 계산해 채운다(F-02). */
  daysLeft: number
  /** 유통기한('YYYY-MM-DD'). 저장소에서 읽은 식재료에만 있다. */
  expiry?: string
}

/** 저장소에 들어가는 식재료(F-01). 남은 날수 대신 유통기한 날짜를 저장한다. */
export type StoredIngredient = Omit<Ingredient, 'daysLeft' | 'expiry'> & { expiry: string }

export type RecipeIngredient = { name: string; amount: string }

export type Recipe = {
  id: string
  name: string
  minutes: number
  level: '쉬움' | '보통' | '어려움'
  servings: number
  ingredients: RecipeIngredient[]
  steps: string[]
  /** 추천 탭 목록에 쓰는 사유 문구(홈 카드에는 쓰지 않음) */
  reason: string
  /** 부족한 재료 수. 0이면 "재료 충분" */
  missing: number
  /** 유통기한 임박 재료를 쓰는 레시피인가(추천 탭의 "유통기한 임박 재료" 필터). 실제로는 F-11 추천 규칙이 계산한다. */
  usesExpiring: boolean
}

export type Notice = { id: string; title: string; date: string; body: string; isNew: boolean }

export type Mall = { id: string; name: string; initial: string }

export type PriceResult = {
  id: string
  title: string
  mall: string
  delivery: string
  price: number
}

export type CommunityPost = {
  id: string
  category: '간단 레시피' | '요리 꿀팁'
  title: string
  summary: string
  author: string
  ago: string
  likes: number
  comments: number
}
