// 저장소(F-01). 서버가 없어서 사용자 데이터는 브라우저 localStorage에 둔다(개발계획 3장).
// 저장 코드는 이 파일에만 둔다. 화면은 `store`의 함수만 부른다.
//
// - 키: 식재료, 찜, 알림 스위치, 냉장고 연동(체험). 처음 읽을 때 값이 없으면 시드(data/mock.ts)로 채운다.
// - 식재료의 유통기한은 날짜('YYYY-MM-DD')로 저장하고, 남은 날수(daysLeft)는 읽을 때마다 오늘 기준으로 계산한다(F-02).
//   시드의 "며칠 남음"은 처음 채우는 날을 기준으로 날짜로 바꾼다. 그래서 처음 열면 항상 시안과 같은 D-day로 시작한다.
// - localStorage를 못 쓰는 환경(단위 테스트, 사생활 보호 모드 등)에서는 메모리에 둔다. 새로고침하면 사라질 뿐 동작은 같다.
import { favoriteRecipeIds, fridgeSamples, ingredients as seedIngredients, notificationDefaults } from '../data/mock'
import type { Ingredient, StoredIngredient } from '../types'
import { addDays, daysUntil } from './dday'

export type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type NotificationSettings = typeof notificationDefaults
export type NewIngredient = Omit<StoredIngredient, 'id'>
/** connected: 지금 연결된 냉장고 / synced: 한 번이라도 식재료를 가져온 냉장고(다시 연결해도 또 가져오지 않음) */
type FridgeState = { connected: string[]; synced: string[] }

const PREFIX = 'maengi:v1:'
export const KEYS = {
  ingredients: `${PREFIX}ingredients`,
  favorites: `${PREFIX}favorites`,
  notifications: `${PREFIX}notifications`,
  fridges: `${PREFIX}fridges`,
} as const

/** 메모리 저장소(테스트·저장 불가 환경용) */
export function memoryKV(): KV {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  }
}

function browserKV(): KV {
  try {
    const t = `${PREFIX}__test`
    localStorage.setItem(t, '1')
    localStorage.removeItem(t)
    return localStorage
  } catch {
    return memoryKV()
  }
}

export function createStore(kv: KV, now: () => Date = () => new Date()) {
  const read = <T>(key: string): T | null => {
    try {
      const v = kv.getItem(key)
      return v ? (JSON.parse(v) as T) : null
    } catch {
      return null // 깨진 값은 없는 것으로 본다(시드로 다시 채움)
    }
  }
  const write = (key: string, value: unknown) => {
    try {
      kv.setItem(key, JSON.stringify(value))
    } catch {
      // 용량 초과 등으로 못 쓰면 이번 화면에서만 반영된다.
    }
  }

  const seed = (): StoredIngredient[] =>
    seedIngredients.map(({ daysLeft, ...rest }) => ({ ...rest, expiry: addDays(now(), daysLeft) }))

  const storedIngredients = (): StoredIngredient[] => {
    const v = read<StoredIngredient[]>(KEYS.ingredients)
    if (Array.isArray(v)) return v
    const s = seed()
    write(KEYS.ingredients, s)
    return s
  }
  const withDays = (i: StoredIngredient): Ingredient => ({ ...i, daysLeft: daysUntil(i.expiry, now()) })

  return {
    /** 저장된 순서 그대로(시드는 시안 9의 순서, 새로 추가한 것은 맨 앞) */
    ingredients(): Ingredient[] {
      return storedIngredients().map(withDays)
    },

    /** 식재료 추가(F-08). 목록 맨 앞에 넣는다. 같은 이름이 있어도 합치지 않는다(기획서 오픈 이슈 → 가정: 별도 항목). */
    addIngredient(input: NewIngredient): Ingredient {
      const item: StoredIngredient = { ...input, id: `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }
      write(KEYS.ingredients, [item, ...storedIngredients()])
      return withDays(item)
    },

    favorites(): string[] {
      const v = read<string[]>(KEYS.favorites)
      return Array.isArray(v) ? v : [...favoriteRecipeIds]
    },
    isFavorite(id: string): boolean {
      return this.favorites().includes(id)
    },
    /** 찜 토글(F-12). 새로 찜한 것은 목록 끝에 붙는다. 바뀐 뒤의 상태(찜했으면 true)를 돌려준다. */
    toggleFavorite(id: string): boolean {
      const list = this.favorites()
      const on = !list.includes(id)
      write(KEYS.favorites, on ? [...list, id] : list.filter((x) => x !== id))
      return on
    },

    /** 알림 스위치(F-14). 저장된 값이 없거나 일부만 있으면 시안 22의 기본값으로 채운다. */
    notificationSettings(): NotificationSettings {
      return { ...notificationDefaults, ...(read<Partial<NotificationSettings>>(KEYS.notifications) ?? {}) }
    },
    saveNotificationSettings(values: NotificationSettings): void {
      write(KEYS.notifications, values)
    },

    /** 연결된 냉장고 이름(냉장고 연동 체험 P-06) */
    connectedFridges(): string[] {
      return read<FridgeState>(KEYS.fridges)?.connected ?? []
    },
    /**
     * 냉장고 연결(체험). 실제 냉장고 대신, 처음 연결하는 냉장고면 그 냉장고의 샘플 식재료(data/mock.ts)를
     * "냉장고에서 넣은 것"으로 목록에 추가한다. 추가한 식재료를 돌려준다(다시 연결하면 빈 배열).
     */
    connectFridge(name: string): Ingredient[] {
      const st = read<FridgeState>(KEYS.fridges) ?? { connected: [], synced: [] }
      const first = !st.synced.includes(name)
      write(KEYS.fridges, {
        connected: st.connected.includes(name) ? st.connected : [...st.connected, name],
        synced: first ? [...st.synced, name] : st.synced,
      })
      if (!first) return []
      // 맨 앞에 넣으므로 뒤에서부터 넣어 샘플 순서대로 보이게 한다.
      return [...(fridgeSamples[name] ?? [])]
        .reverse()
        .map(({ days, ...rest }) => this.addIngredient({ ...rest, expiry: addDays(now(), days) }))
        .reverse()
    },
    /** 연결 해제. 이미 가져온 식재료는 그대로 둔다. */
    disconnectFridge(name: string): void {
      const st = read<FridgeState>(KEYS.fridges) ?? { connected: [], synced: [] }
      write(KEYS.fridges, { ...st, connected: st.connected.filter((x) => x !== name) })
    },

    /** 샘플 데이터로 되돌리기(F-04). 냉장고 연동도 끊긴다. 다음에 읽을 때 오늘 기준 시드로 다시 채워진다. */
    reset(): void {
      for (const k of Object.values(KEYS)) {
        try {
          kv.removeItem(k)
        } catch {
          // 지우지 못해도 다음 저장에서 덮어쓴다.
        }
      }
    },
  }
}

export type Store = ReturnType<typeof createStore>

/** 앱 전체가 쓰는 저장소 */
export const store: Store = createStore(browserKV())
