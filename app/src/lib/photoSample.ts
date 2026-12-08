// 사진으로 등록 체험(P-05)에서 쓰는 고정 "인식 결과". 실제 사진 인식(AI)은 이번 범위 밖이라(개발계획 3장)
// 어떤 사진을 골라도 이 결과를 보여 주고, 화면에 "체험용 샘플 결과"라고 밝힌다.
// 결과는 샘플 사진(public/sample/ingredients-photo.svg: 양배추·토마토·버섯)과 같은 재료다.
import type { StoragePlace } from '../types'

export type PhotoGuess = {
  name: string
  amount: number
  unit: string
  place: StoragePlace
  /** 등록하는 날부터 유통기한까지의 날수(재료별 보통 보관 기간으로 가정) */
  days: number
}

export const SAMPLE_PHOTO_PATH = 'sample/ingredients-photo.svg'

export const photoSampleResult: PhotoGuess[] = [
  { name: '양배추', amount: 1, unit: '개', place: '냉장', days: 10 },
  { name: '토마토', amount: 3, unit: '개', place: '냉장', days: 5 },
  { name: '양송이버섯', amount: 1, unit: '팩', place: '냉장', days: 3 },
]
