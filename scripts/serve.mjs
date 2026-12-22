import { createServer } from 'node:http'
import { statSync, createReadStream } from 'node:fs'
const port = Number(process.env.PORT || 4173)
const files = {
  '/index.html': 'text/html; charset=utf-8',
  '/watch.html': 'text/html; charset=utf-8',
  '/cover.png': 'image/png',
  '/demo.mp4': 'video/mp4',
  '/demo.vtt': 'text/vtt',
  '/replay.json': 'application/json',
}
const server = createServer((req, res) => {
  const path = req.url?.split('?')[0] === '/' ? '/index.html' : req.url?.split('?')[0]
  const file = 'dist' + path
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !Object.hasOwn(files, path) ||
    !statSync(file, { throwIfNoEntry: false })
  ) {
    res.writeHead(404)
    res.end('Not found')
    return
  }
  const size = statSync(file).size,
    h = {
      'content-type': files[path],
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'accept-ranges': 'bytes',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
  const start = range ? Number(range[1]) : 0,
    end = range?.[2] ? Math.min(size - 1, Number(range[2])) : size - 1
  if (start > end || start >= size) {
    res.writeHead(416, { 'content-range': 'bytes */' + size })
    res.end()
    return
  }
  if (range) h['content-range'] = 'bytes ' + start + '-' + end + '/' + size
  res.writeHead(range ? 206 : 200, { ...h, 'content-length': end - start + 1 })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(file, { start, end }).pipe(res)
})
server.listen(port, '127.0.0.1', () =>
  console.log('PatchWitness at http://127.0.0.1:' + server.address().port),
)
