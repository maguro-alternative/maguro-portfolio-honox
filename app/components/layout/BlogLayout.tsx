import type { Child } from 'hono/jsx'
import Header from '../commonUI/Header'
import Footer from './Footer'
import SpotlightAndWave from '../../islands/SpotLightAndWave'

/**
 * 記事ページ用。波背景は読書中に視線を奪うので、本文の紙面には敷かずタイトル部分だけに閉じ込める。
 * Header / Footer は他ページと共有の白文字部品なので、明るい紙面には載せず、波背景の帯と暗い帯の上に置く。
 */
export default function BlogLayout({
  hero,
  children,
}: {
  hero: Child
  children: Child
}) {
  return (
    <div className="blog-paper antialiased min-h-screen">
      <div className="relative overflow-hidden text-white">
        <SpotlightAndWave contained />
        <div className="relative z-10">
          <div className="container mx-auto">
            <Header />
          </div>
          <div className="max-w-3xl mx-auto px-4 pt-6 md:pt-10 pb-10">
            {hero}
          </div>
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 pt-10 pb-16">{children}</div>
      <div className="blog-band">
        <Footer />
      </div>
    </div>
  )
}
