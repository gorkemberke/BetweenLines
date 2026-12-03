# BetweenLines

A social reading app for sharing the lines that stayed with you, and why.

[Open BetweenLines](https://gorkemberke.github.io/BetweenLines/)

- **Personal feed:** Write, search, and save highlights on this device. Drafts stay local, and the personal feed works offline after the first online visit.
- **Community:** Sign in to publish highlights, reply to readers, and sync community bookmarks across devices. To reuse a personal highlight, choose **Toplulukta paylaş…**, review the copied text, and publish it explicitly. The original stays in the personal feed.

## Local development

Run `python -m http.server 8000` in this directory and open `http://localhost:8000/`. A local server is needed for modules and the offline worker.

To check the personal feed and offline flow, install Python Playwright and Chromium (`pip install playwright`, then `python -m playwright install chromium`). While the server is running:

```sh
python tests/smoke.py http://localhost:8000/
```

See [account and beta setup](ACCOUNT_SETUP.md) and [moderation](MODERATION.md).
