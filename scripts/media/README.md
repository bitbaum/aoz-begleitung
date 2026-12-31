# Voice and pictures of the walkthrough

The text is `src/lib/simulation/guides.ts`. After changing a sentence:

```bash
# Voice: Thorsten (rhasspy/piper-voices, model MIT, recordings CC0). Needs ffmpeg.
pip install piper-tts==1.9.2
MODEL=de_DE-thorsten-high.onnx pnpm exec sitekit-guide-voice \
  src/lib/simulation/guides.ts public/demo-voice scripts/media/say.json

# Pictures for /arbeit: the walkthrough test, on an empty database, then to webp.
SHOTS=public/arbeit PHONE=0 pnpm exec playwright test -c playwright.launch.config.ts walkthrough
```

Every recording has its sentences' beginnings in `cues.json`, so the film shows each
as it is said. The same command without `MODEL` only brings that file up to date.

`say.json` says how the voice should read a word. `guides.test.ts` fails while
voice or pictures are missing, or the voice says something else.
