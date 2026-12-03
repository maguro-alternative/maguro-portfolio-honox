import type { Child } from 'hono/jsx'
import Header from '../commonUI/Header'
import Footer from './Footer'

/**
 * 記事ページ用。他ページの波背景は読書中に視線を奪うので、ここでは使わず不透明な紙面だけにする。
 * Header / Footer は他ページと共有の白文字部品なので、紙面を明るくしても暗い帯の上に残す。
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
      <div className="blog-band">
        <div className="container mx-auto">
          <Header />
        </div>
        <div className="max-w-3xl mx-auto px-4 pt-6 md:pt-10 pb-10">
          {hero}
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 pt-10 pb-16">{children}</div>
      <div className="blog-band">
        <Footer />
      </div>
    </div>
  )
}
