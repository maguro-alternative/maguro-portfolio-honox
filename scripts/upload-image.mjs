// 記事用の画像を縮小・WebP 化して R2（maguro-blog-images）へ上げ、記事に貼る Markdown を出力する。
//
//   npm run upload-image -- <記事の slug> <画像ファイル...>
//
// 例: npm run upload-image -- yapc2026 ~/Desktop/IMG_0001.jpg ~/Desktop/IMG_0002.png
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import sharp from 'sharp'

const BUCKET = 'maguro-blog-images'
const PUBLIC_ORIGIN = 'https://images.maguro-alternative.com'
const MAX_WIDTH = 1600
const QUALITY = 80

const [slug, ...files] = process.argv.slice(2)

if (!slug || files.length === 0) {
  console.error('使い方: npm run upload-image -- <記事の slug> <画像ファイル...>')
  process.exit(1)
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  console.error(`slug は英小文字・数字・ハイフンだけにしてください: ${slug}`)
  process.exit(1)
}
if (!existsSync(resolve('app/content/posts', `${slug}.md`))) {
  console.warn(`注意: app/content/posts/${slug}.md がまだありません（このまま上げます）`)
}

// 日本語や空白を含むファイル名は URL で扱いにくいので、英数字以外は潰して内容のハッシュで一意にする
function keyFor(file, body) {
  const stem =
    basename(file, extname(file))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'image'
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 8)
  return `blog/${slug}/${stem}-${hash}.webp`
}

const wrangler = resolve('node_modules/.bin/wrangler')
const work = await mkdtemp(join(tmpdir(), 'upload-image-'))
const lines = []

try {
  for (const file of files) {
    const input = resolve(file)
    // rotate() は EXIF の向きを画素に焼き込む。sharp は既定でメタデータを書き出さないので、位置情報も落ちる
    const { data, info } = await sharp(input, { animated: true })
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toBuffer({ resolveWithObject: true })

    const key = keyFor(file, data)
    const out = join(work, basename(key))
    await writeFile(out, data)

    // 名前に内容のハッシュが入っていて同じ URL の中身は変わらないので、immutable で長期キャッシュさせてよい
    execFileSync(
      wrangler,
      [
        'r2', 'object', 'put', `${BUCKET}/${key}`,
        '--file', out,
        '--content-type', 'image/webp',
        '--cache-control', 'public, max-age=31536000, immutable',
        '--remote',
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] }
    )

    const kb = Math.round(data.length / 1024)
    console.error(`✔ ${basename(file)} → ${key} (${info.width}x${info.height}, ${kb}KB)`)
    lines.push(`![${basename(file, extname(file))}](${PUBLIC_ORIGIN}/${key})`)
  }
} finally {
  await rm(work, { recursive: true, force: true })
}

console.log(`\n${lines.join('\n\n')}`)
