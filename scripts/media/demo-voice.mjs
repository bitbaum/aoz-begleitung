#!/usr/bin/env node
/**
 * Speaks the walkthroughs of /demo (`src/lib/simulation/guides.ts`) into
 * `public/demo-voice`, one file per step, and notes the text each file says.
 * `guides.test.ts` compares the two, so a changed sentence without a new
 * recording fails the check.
 *
 *   python3 -m venv /tmp/piper && /tmp/piper/bin/pip install piper-tts==1.9.2
 *   PIPER=/tmp/piper/bin/piper MODEL=/tmp/de_DE-thorsten-high.onnx node scripts/media/demo-voice.mjs
 *
 * Needs ffmpeg. The voice is Thorsten (rhasspy/piper-voices, model MIT,
 * recordings CC0), free for commercial use. Playing a file costs nothing.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GUIDES, voiceOf } from '../../src/lib/simulation/guides.ts'

const OUT = fileURLToPath(new URL('../../public/demo-voice/', import.meta.url))
const INDEX = join(OUT, 'index.json')
const { PIPER = 'piper', MODEL } = process.env
if (!MODEL) throw new Error('MODEL: path to de_DE-thorsten-high.onnx')

/** Swiss spelling and English words, as the German voice has to read them. */
const SAY = [
  [/Jobcoach/g, 'Dschobb-Koutsch'],
  [/Team/g, 'Tiem'],
  [/Selam/g, 'Sellamm'],
  [/Tandem/g, 'Tanndem'],
  [/Zuoberst/g, 'Zu oberst'],
  [/zuoberst/g, 'zu oberst'],
  [/weiss/g, 'weiß'],
  [/schliessen/g, 'schließen'],
]

mkdirSync(OUT, { recursive: true })
const before = readdirSync(OUT).includes('index.json')
  ? JSON.parse(readFileSync(INDEX, 'utf8'))
  : {}
const lines = Object.entries(GUIDES).flatMap(([role, guide]) =>
  guide.steps.map((step, index) => [voiceOf(role, index), step.text]),
)
const work = mkdtempSync(join(tmpdir(), 'demo-voice-'))
for (const [file, text] of lines) {
  if (before[file] === text) continue
  const wav = join(work, `${file}.wav`)
  const input = SAY.reduce((said, [from, to]) => said.replace(from, to), text)
  const speak = ['-m', MODEL, '-f', wav, '--sentence-silence', '0.35', '--length-scale', '1.05']
  execFileSync(PIPER, speak, { input })
  const encode = [
    '-v',
    'error',
    '-y',
    '-i',
    wav,
    '-af',
    'loudnorm=I=-18',
    '-ar',
    '44100',
    '-ac',
    '1',
  ]
  const to = ['-c:a', 'aac', '-b:a', '56k', '-map_metadata', '-1', '-movflags', '+faststart']
  execFileSync('ffmpeg', [...encode, ...to, join(OUT, `${file}.m4a`)])
  console.log(file)
}
for (const name of readdirSync(OUT)) {
  if (name.endsWith('.m4a') && !lines.some(([file]) => `${file}.m4a` === name))
    rmSync(join(OUT, name))
}
rmSync(work, { recursive: true, force: true })
writeFileSync(INDEX, `${JSON.stringify(Object.fromEntries(lines), null, 2)}\n`)
