# Clavid Engine

**Video your AI agent can edit.**

One timeline file in, MP4 out. Every title, shape and clip stays editable.

A video is one JSON document. Your agent writes it, changes one part at a time with checked edits, and
renders it to MP4, WebM, GIF or a still image.

![Short cuts from five videos: a product film, a space battle, a chart, a fantasy battle and a racing trailer](https://raw.githubusercontent.com/anbturki/clavid-engine/main/docs/demo.webp)

Cuts from [Clavid Examples](https://github.com/anbturki/clavid-examples). Picture credits are listed there.

> Early release (0.x): the timeline format and API may still change.

## What it does

| You get | How |
|---|---|
| Edits instead of rewrites | Move, trim, split and update operations, each with a JSON Schema an agent can read |
| Clear errors | A timeline is validated before anything renders, and each problem names its path |
| Exact timing | The page is moved to each frame and waits for fonts, images and video before capture |
| Video, sound and captions together | Tracks for text, images, video, audio, subtitles and animated compositions |
| Faster exports | Frames render in parallel pages and are joined at the end |

## Requirements

- [Bun](https://bun.sh) 1.4 or later. Node.js is not supported yet.
- `ffmpeg` and `ffprobe` on your `PATH`
- Chromium for Playwright: `bunx playwright-core@1.63.0 install chromium`

## Try it

```bash
git clone https://github.com/anbturki/clavid-engine.git
cd clavid-engine
bun install
bunx playwright-core@1.63.0 install chromium
mkdir -p out
bun src/cli.ts render examples/basic/timeline.json out/basic.mp4
```

`examples/media` also uses video, sound and captions. Run `bash examples/media/make-media.sh` first to
generate its test files.

## A timeline

```json
{
  "version": 1,
  "width": 1920,
  "height": 1080,
  "fps": 30,
  "durationInFrames": 90,
  "background": "#07090D",
  "tracks": [
    {
      "id": "titles",
      "clips": [
        {
          "id": "title",
          "kind": "text",
          "text": "Hello",
          "start": 0,
          "duration": 60,
          "transitionIn": { "kind": "fade", "duration": 10 }
        }
      ]
    }
  ]
}
```

## Edit and render from code

```ts
import { applyOps, createEngine, validateTimeline } from "clavid-engine";

const checked = validateTimeline(await Bun.file("timeline.json").json());
if (!checked.ok) throw new Error(checked.errors[0]?.message);

const { timeline } = applyOps(checked.timeline, [
  { op: "update_clip", input: { clipId: "title", set: { text: "Hello again" } } },
  { op: "move_clip", input: { clipId: "title", start: 15 } },
]);

const engine = createEngine({});
await engine.render(timeline, { assetRoot: ".", out: "hello.mp4" });
await engine.close();
```

- `editOpCatalogue()` lists every edit with its JSON Schema: give it to your agent.
- `timelineJsonSchema()` returns the JSON Schema of the whole document.

## Untrusted timelines

By default a timeline can load media from any URL, including addresses on your own network. For timelines
from people you do not trust, use `createEngine({}, { lockNetwork: true })`: renders reach web fonts only
and remote media is refused, so download media into the asset folder first. Media files are still decoded
by `ffmpeg` and Chromium, so run them in an isolated environment.

## Development

```bash
bun run typecheck
bun run lint
bun test
```

Set `CLAVID_FFMPEG`, `CLAVID_FFPROBE` or `CLAVID_CHROMIUM` to use other binaries with the command line.

## More Clavid

| Project | What it is for |
|---|---|
| [Clavid MCP](https://github.com/anbturki/clavid-mcp) | Lets your AI agent make and edit videos in a folder |
| [Clavid Editor](https://github.com/anbturki/clavid-editor) | Watch those videos and change them by hand |
| [Clavid Examples](https://github.com/anbturki/clavid-examples) | Videos to open, change and render |

## Licence

[Apache-2.0](LICENSE). Third-party work is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
