// Generates synthetic, disposable test inputs. No personal or GitHub keys are read.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'

const run = (args) => {
  const c = spawnSync('ssh-keygen', args, { encoding: 'utf8', windowsHide: true })
  if (c.status !== 0) throw Error(c.error?.message || c.stderr)
}
mkdirSync('artifacts', { recursive: true })
const dir = mkdtempSync('artifacts/test-signers-')
try {
  const fixtures = []
  for (let i = 0; i < 12; i++) {
    const key = join(dir, 'test-' + i)
    run(['-q', '-t', 'ed25519', '-C', 'synthetic', '-N', '', '-f', key])
    for (const alg of ['sha256', 'sha512']) {
      const msg = join(dir, 'test-' + i + '-' + alg + '.txt')
      const text =
        'PatchWitness / synthetic interoperability fixture\nSession: ' +
        randomBytes(24).toString('hex') +
        '\n'
      writeFileSync(msg, text)
      run(['-q', '-Y', 'sign', '-n', 'patchwitness-v1', '-O', 'hashalg=' + alg, '-f', key, msg])
      const read = (f) => readFileSync(f, 'utf8').trim().replace(/\r\n/g, '\n')
      fixtures.push({
        alg,
        text,
        publicKey: read(key + '.pub')
          .split(' ')
          .slice(0, 2)
          .join(' '),
        signature: read(msg + '.sig'),
      })
    }
  }
  writeFileSync('bench/signatures.json', JSON.stringify(fixtures, null, 2) + '\n')
} finally {
  // Only the fresh directory allocated by this script is removed.
  rmSync(dir, { recursive: true, force: true })
}
