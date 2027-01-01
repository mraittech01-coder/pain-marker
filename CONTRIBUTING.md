# Contributing

Bug reports, translations, accessibility fixes and corrections from clinicians are all welcome.

1. For anything bigger than a small fix, open an issue first.
2. Fork, create a branch, then run `npm install` and `npm run dev`.
3. Run `npm test` and `npm run build` before you open a pull request.
4. Say what you changed and, for visual changes, add a screenshot.

**Body part names** live in `scripts/regions.py`. Rebuild `public/body.json` after changing them; the command is at the top of `scripts/build-body.py` (it needs Python and NumPy).

**Never put real patient information** in an issue, screenshot or test.

Contributions are released under the MIT license.
