import { Outlet, useMatches } from 'react-router-dom'
import { LANDING_URL } from '../lib/session'
import TabBar from './TabBar'
import ToastProvider from './Toast'

// 모바일 프레임: 폭 360~430px, 데스크톱에서는 가운데에 세로로 꽉 찬 프레임으로 보인다.
// 본문만 스크롤된다. 하단 탭은 라우트의 handle.tab이 true인 화면에서만 보인다(screens.ts).
export default function Layout() {
  const showTab = useMatches().some((m) => (m.handle as { tab?: boolean } | undefined)?.tab)

  return (
    <>
      {/* 배포본·넓은 화면에서만: 프레임 바깥 왼쪽 위에 소개 페이지로 가는 링크 */}
      {LANDING_URL && (
        <a
          href={LANDING_URL}
          className="fixed left-6 top-5 z-50 hidden items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[14px] font-bold text-primary-dark shadow-sm hover:bg-primary-faint min-[900px]:flex"
        >
          ← 서비스 소개 · 시연 영상
        </a>
      )}
      <div className="relative mx-auto flex h-dvh w-full min-w-[360px] max-w-[430px] flex-col bg-white shadow-sm">
        <ToastProvider>
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Outlet />
          </main>
          {showTab && <TabBar />}
        </ToastProvider>
      </div>
    </>
  )
}
