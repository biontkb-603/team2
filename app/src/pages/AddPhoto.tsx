import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import AddModeTabs from '../components/AddModeTabs'
import Button from '../components/Button'
import DdayBadge from '../components/DdayBadge'
import { CameraIcon, CheckCircleIcon } from '../components/Icons'
import { useToast } from '../components/toastContext'
import TopBar from '../components/TopBar'
import { addDays, ddayInfo } from '../lib/dday'
import { photoSampleResult, SAMPLE_PHOTO_PATH } from '../lib/photoSample'
import { store } from '../lib/storage'

type Phase = { step: 'idle' } | { step: 'analyzing'; url: string } | { step: 'result'; url: string }

/** 인식하는 척 기다리는 시간(ms) */
const ANALYZE_MS = 1600

// 화면 11: 사진으로 등록 — 체험(P-05). 사진 촬영(휴대폰은 카메라가 열림)·앨범 선택은 실제로 사진을 받지만,
// 사진 인식(AI)은 이번 범위 밖이라 정해 둔 샘플 결과(lib/photoSample.ts)를 보여 주고 "체험용 샘플 결과"라고 밝힌다.
// 결과에서 고른 재료만 저장소에 추가한다(기획서 F5-05 "확인한 뒤 등록"). 카메라가 없는 PC에서도 해 볼 수 있게 샘플 사진 버튼을 둔다.
export default function AddPhoto() {
  const navigate = useNavigate()
  const toast = useToast()
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<Phase>({ step: 'idle' })
  const [picked, setPicked] = useState(() => photoSampleResult.map(() => true))

  // 분석 중 → 결과
  useEffect(() => {
    if (phase.step !== 'analyzing') return
    const t = setTimeout(() => setPhase({ step: 'result', url: phase.url }), ANALYZE_MS)
    return () => clearTimeout(t)
  }, [phase])

  // 고른 사진의 임시 주소는 다 쓰면 돌려준다.
  const url = phase.step === 'idle' ? null : phase.url
  useEffect(
    () => () => {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    },
    [url],
  )

  const start = (src: string) => {
    setPicked(photoSampleResult.map(() => true))
    setPhase({ step: 'analyzing', url: src })
  }
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // 같은 사진을 다시 골라도 바뀌도록
    if (f) start(URL.createObjectURL(f))
  }

  const count = picked.filter(Boolean).length
  const addAll = () => {
    const today = new Date()
    // 저장소는 새 항목을 맨 앞에 넣으므로 뒤에서부터 넣어 목록에 결과 화면과 같은 순서로 나오게 한다.
    photoSampleResult
      .map((g, i) => ({ g, on: picked[i] }))
      .reverse()
      .forEach(({ g, on }) => {
        if (on) store.addIngredient({ name: g.name, amount: g.amount, unit: g.unit, place: g.place, expiry: addDays(today, g.days) })
      })
    toast.show(`${count}개를 냉장고에 추가했어요`)
    navigate('/fridge')
  }

  return (
    <div className="flex min-h-full flex-col pb-[29px]">
      <TopBar title="사진으로 등록" back="/fridge" />
      <div className="px-[25px]">
        <AddModeTabs current="photo" />
      </div>

      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onFile} aria-label="사진 촬영" />
      <input ref={album} type="file" accept="image/*" hidden onChange={onFile} aria-label="앨범 사진" />

      {phase.step === 'idle' && (
        <>
          <div className="mx-[25px] mt-6 flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary-mid/70 bg-primary-faint px-6 text-center">
            <CameraIcon width={60} height={60} className="text-primary" strokeWidth={1.4} />
            <p className="mt-3.5 text-[18px] font-bold leading-7">식재료를 찍어 주세요</p>
            <p className="mt-[11px] text-[15px] leading-[22px] text-ink-muted">
              AI가 사진 속 식재료를 알아보고
              <br />
              이름과 수량을 채워 드려요
            </p>
          </div>

          <div className="mt-[18px] space-y-[17px] px-[25px]">
            <Button full onClick={() => camera.current?.click()}>
              사진 촬영하기
            </Button>
            <Button full variant="outline" onClick={() => album.current?.click()}>
              앨범에서 선택하기
            </Button>
            <button
              type="button"
              onClick={() => start(import.meta.env.BASE_URL + SAMPLE_PHOTO_PATH)}
              className="mx-auto block text-[14px] text-ink-muted underline underline-offset-2"
            >
              샘플 사진으로 체험하기
            </button>
          </div>
        </>
      )}

      {phase.step === 'analyzing' && (
        <div className="relative mx-[25px] mt-6 overflow-hidden rounded-2xl" aria-busy="true">
          <img src={phase.url} alt="고른 사진" className="aspect-[4/3] w-full object-cover" />
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink/45 text-white">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/40 border-t-white" />
            <p className="mt-3 text-[16px] font-bold">식재료를 알아보는 중이에요…</p>
          </div>
        </div>
      )}

      {phase.step === 'result' && (
        <>
          <div className="mx-[25px] mt-5 flex items-center gap-4">
            <img src={phase.url} alt="고른 사진" className="h-[72px] w-[96px] shrink-0 rounded-xl object-cover" />
            <div>
              <p className="text-[18px] font-bold leading-7">식재료 {photoSampleResult.length}개를 찾았어요</p>
              <p className="break-keep text-[13px] leading-[19px] text-ink-muted">체험용 샘플 결과예요. 추가할 재료를 골라 주세요.</p>
            </div>
          </div>

          <ul className="mt-4 space-y-[11px] px-[25px]">
            {photoSampleResult.map((g, i) => {
              const d = ddayInfo(g.days)
              const on = picked[i]
              return (
                <li key={g.name}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setPicked((p) => p.map((v, k) => (k === i ? !v : v)))}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left ${on ? 'border-primary bg-primary-faint' : 'border-line bg-white'}`}
                  >
                    {on ? <CheckCircleIcon className="shrink-0 text-primary" /> : <span className="h-[26px] w-[26px] shrink-0 rounded-full border-2 border-line" />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold">{g.name}</span>
                      <span className="block text-[13px] text-ink-muted">
                        {g.amount}
                        {g.unit} · {g.place}
                      </span>
                    </span>
                    <DdayBadge tone={d.tone} label={d.label} />
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 break-keep px-[25px] text-[12px] leading-[18px] text-ink-nav">실제 사진 인식은 다음 단계에서 연결해요. 유통기한은 재료별 보통 보관 기간으로 채웠어요.</p>

          <div className="sticky bottom-0 mt-auto space-y-3 bg-white px-[25px] pt-4">
            <Button full disabled={count === 0} onClick={addAll}>
              {count}개 추가하기
            </Button>
            <button type="button" onClick={() => setPhase({ step: 'idle' })} className="mx-auto block text-[14px] text-ink-muted">
              다시 고르기
            </button>
          </div>
        </>
      )}
    </div>
  )
}
