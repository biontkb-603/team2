import { beforeEach, describe, expect, test } from 'vitest'
import { favoriteRecipeIds, ingredients as seed, notificationDefaults } from '../data/mock'
import { createStore, KEYS, memoryKV, type KV } from './storage'

// 저장소(F-01). 실제 localStorage 대신 메모리 저장소와 고정된 "오늘"로 확인한다.
const today = new Date(2026, 11, 8)
let kv: KV
let store: ReturnType<typeof createStore>
beforeEach(() => {
  kv = memoryKV()
  store = createStore(kv, () => today)
})

describe('식재료', () => {
  test('처음 읽으면 시드 12개를 오늘 기준 날짜로 채우고, 남은 날수는 시드와 같다', () => {
    const list = store.ingredients()
    expect(list.map((i) => [i.name, i.daysLeft])).toEqual(seed.map((i) => [i.name, i.daysLeft]))
    expect(list[0]).toMatchObject({ name: '대파', expiry: '2026-12-09', daysLeft: 1 })
    expect(kv.getItem(KEYS.ingredients)).not.toBeNull()
  })

  test('하루가 지나면 남은 날수가 하나씩 줄어든다(날짜로 저장하므로)', () => {
    store.ingredients()
    const tomorrow = createStore(kv, () => new Date(2026, 11, 9))
    expect(tomorrow.ingredients().slice(0, 3).map((i) => i.daysLeft)).toEqual([0, 1, 2])
  })

  test('추가하면 맨 앞에 붙고, 다시 읽어도 남아 있다', () => {
    const added = store.addIngredient({ name: '두부', amount: 2, unit: '팩', place: '냉장', expiry: '2026-12-10' })
    expect(added.daysLeft).toBe(2)
    const again = createStore(kv, () => today).ingredients()
    expect(again).toHaveLength(13)
    expect(again[0]).toMatchObject({ name: '두부', amount: 2, unit: '팩', place: '냉장', daysLeft: 2 })
    expect(new Set(again.map((i) => i.id)).size).toBe(13)
  })

  test('같은 이름도 별도 항목으로 추가한다', () => {
    store.addIngredient({ name: '대파', amount: 1, unit: '개', place: '냉장', expiry: '2026-12-20' })
    expect(store.ingredients().filter((i) => i.name === '대파')).toHaveLength(2)
  })

  test('저장 값이 깨져 있으면 시드로 다시 채운다', () => {
    kv.setItem(KEYS.ingredients, '{not json')
    expect(store.ingredients()).toHaveLength(12)
  })
})

describe('찜', () => {
  test('처음에는 시안의 찜(참치마요 덮밥)', () => {
    expect(store.favorites()).toEqual(favoriteRecipeIds)
    expect(store.isFavorite('tuna-mayo')).toBe(true)
  })
  test('토글은 저장되고 바뀐 상태를 돌려준다', () => {
    expect(store.toggleFavorite('tofu-kimchi')).toBe(true)
    expect(store.toggleFavorite('tuna-mayo')).toBe(false)
    expect(createStore(kv, () => today).favorites()).toEqual(['tofu-kimchi'])
  })
})

describe('알림 스위치', () => {
  test('처음에는 시안 22의 기본값', () => {
    expect(store.notificationSettings()).toEqual(notificationDefaults)
  })
  test('저장한 값이 유지되고, 빠진 항목은 기본값으로 채운다', () => {
    store.saveNotificationSettings({ ...notificationDefaults, priceChange: true, notice: false })
    expect(createStore(kv, () => today).notificationSettings()).toMatchObject({ priceChange: true, notice: false, expiring: true })
    kv.setItem(KEYS.notifications, JSON.stringify({ event: true }))
    expect(store.notificationSettings()).toEqual({ ...notificationDefaults, event: true })
  })
})

describe('냉장고 연동(체험)', () => {
  test('처음 연결하면 그 냉장고의 샘플 식재료를 맨 앞에 순서대로 추가한다', () => {
    expect(store.connectedFridges()).toEqual([])
    const added = store.connectFridge('우리집 냉장고')
    expect(added.map((i) => [i.name, i.daysLeft])).toEqual([['요거트', 7], ['사과', 14], ['아이스크림', 90]])
    expect(store.ingredients().slice(0, 3).map((i) => i.name)).toEqual(['요거트', '사과', '아이스크림'])
    expect(store.ingredients()).toHaveLength(15)
    expect(store.connectedFridges()).toEqual(['우리집 냉장고'])
  })
  test('해제해도 가져온 식재료는 남고, 다시 연결해도 또 가져오지 않는다', () => {
    store.connectFridge('우리집 냉장고')
    store.disconnectFridge('우리집 냉장고')
    expect(store.connectedFridges()).toEqual([])
    expect(store.ingredients()).toHaveLength(15)
    expect(store.connectFridge('우리집 냉장고')).toEqual([])
    expect(store.ingredients()).toHaveLength(15)
    expect(store.connectedFridges()).toEqual(['우리집 냉장고'])
  })
  test('두 대를 연결하면 각각 가져온다', () => {
    store.connectFridge('우리집 냉장고')
    store.connectFridge('주방 냉장고')
    expect(store.connectedFridges()).toEqual(['우리집 냉장고', '주방 냉장고'])
    expect(store.ingredients()).toHaveLength(17)
  })
})

describe('초기화', () => {
  test('모든 키를 지우고, 다음에 읽으면 시드로 돌아간다', () => {
    store.addIngredient({ name: '두부', amount: 1, unit: '개', place: '냉장', expiry: '2026-12-10' })
    store.toggleFavorite('tuna-mayo')
    store.saveNotificationSettings({ ...notificationDefaults, all: false })
    store.connectFridge('주방 냉장고')
    store.reset()
    for (const k of Object.values(KEYS)) expect(kv.getItem(k)).toBeNull()
    expect(store.ingredients()).toHaveLength(12)
    expect(store.favorites()).toEqual(favoriteRecipeIds)
    expect(store.notificationSettings()).toEqual(notificationDefaults)
    expect(store.connectedFridges()).toEqual([])
  })
})
