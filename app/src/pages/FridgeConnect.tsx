import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FridgeIcon } from '../components/Icons'
import { useToast } from '../components/toastContext'
import TopBar from '../components/TopBar'
import { connectableFridges } from '../data/mock'
import { store } from '../lib/storage'

const STEPS = ['냉장고 전원을 켜고 Wi-Fi에 연결해 주세요', '휴대폰도 같은 Wi-Fi에 연결해 주세요', '아래 목록에서 내 냉장고를 선택해 주세요']

/** 찾는 척·연결하는 척 기다리는 시간(ms) */
const SEARCH_MS = 1400
const CONNECT_MS = 1100

// 화면 21: 냉장고 연동하기 — 체험(P-06). 실제 스마트 냉장고 연동(제조사 API·서버)은 범위 밖이라(개발계획 3장)
// 같은 Wi-Fi에서 찾는 과정을 흉내 내고 시안의 두 냉장고를 보여 준다. [연결]하면 그 냉장고의 샘플 식재료를
// "냉장고에서 넣은 것"으로 목록에 추가한다(F6-04). 연결된 냉장고는 [연결] 대신 연결됨과 [해제]를 보여 준다(기획서 제안).
// 진입: 홈 팝업 [연동하러 가기], 마이페이지 "냉장고 연동 관리"(F6-01). [완료]는 들어온 화면으로 돌아간다.
export default function FridgeConnect() {
  const navigate = useNavigate()
  const toast = useToast()
  const [searching, setSearching] = useState(true)
  const [connected, setConnected] = useState(() => store.connectedFridges())
  const [connecting, setConnecting] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setSearching(false), SEARCH_MS)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (!connecting) return
    const t = setTimeout(() => {
      const added = store.connectFridge(connecting)
      setConnected(store.connectedFridges())
      setConnecting(null)
      toast.show(added.length ? `${connecting}에서 식재료 ${added.length}개를 가져왔어요` : `${connecting}에 연결했어요`)
    }, CONNECT_MS)
    return () => clearTimeout(t)
  }, [connecting, toast])

  const disconnect = (name: string) => {
    store.disconnectFridge(name)
    setConnected(store.connectedFridges())
    toast.show(`${name} 연결을 해제했어요`)
  }

  const done = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/mypage', { replace: true }))

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="냉장고 연동하기" back="/mypage" />

      <div className="px-[21px] pb-6">
        <div className="flex flex-col items-center pt-[13px] text-center">
          <span className="flex h-[117px] w-[117px] items-center justify-center rounded-full bg-primary-tint text-primary">
            <FridgeIcon width={56} height={56} strokeWidth={1.6} />
          </span>
          <p className="mt-[17px] text-[15px] leading-[24px] text-ink-muted">
            냉장고와 연동하면 넣고 뺀 식재료가
            <br />
            자동으로 냉장고 목록에 반영돼요
          </p>
        </div>

        <h2 className="mt-[29px] text-[19px] font-bold">연동 방법</h2>
        <ol className="mt-[14px] space-y-[11px]">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-3 rounded-2xl border border-line px-4 py-[13px] text-[15px]">
              <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-primary-tint text-[14px] font-bold text-primary-dark">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>

        <h2 className="mt-[29px] text-[19px] font-bold">연결 가능한 냉장고</h2>
        {searching ? (
          <div className="mt-[14px] flex items-center justify-center gap-3 rounded-2xl border border-line py-8 text-[15px] text-ink-muted" aria-busy="true">
            <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-primary/30 border-t-primary" />
            같은 Wi-Fi에서 냉장고를 찾는 중이에요…
          </div>
        ) : (
          <ul className="mt-[14px] space-y-[13px]">
            {connectableFridges.map((name) => {
              const on = connected.includes(name)
              const busy = connecting === name
              return (
                <li key={name} className={`flex items-center gap-4 rounded-2xl border px-4 py-[15px] ${on ? 'border-primary bg-primary-faint' : 'border-line'}`}>
                  <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary">
                    <FridgeIcon width={24} height={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold">{name}</span>
                    <span className={`block text-[13px] ${on ? 'font-medium text-primary' : 'text-ink-muted'}`}>
                      {on ? '연결됨 · 식재료를 자동으로 반영해요' : busy ? '연결하는 중…' : '같은 Wi-Fi에서 찾았어요'}
                    </span>
                  </span>
                  {on ? (
                    <button type="button" onClick={() => disconnect(name)} aria-label={`${name} 연결 해제`} className="px-2 py-2 text-[15px] font-medium text-ink-muted">
                      해제
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={connecting !== null}
                      onClick={() => setConnecting(name)}
                      aria-label={`${name} 연결`}
                      className="px-2 py-2 text-[16px] font-bold text-primary disabled:text-ink-nav"
                    >
                      연결
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-3 break-keep text-[12px] leading-[18px] text-ink-nav">
          체험용이에요. 실제 냉장고 대신 샘플 냉장고와 샘플 식재료로 보여 드려요.
        </p>
      </div>

      <div className="sticky bottom-0 mt-auto border-t border-line/60 bg-white">
        <button type="button" onClick={done} className="h-[78px] w-full text-[17px] font-bold text-primary-dark">
          완료
        </button>
      </div>
    </div>
  )
}
