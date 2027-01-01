# Pain Marker

Tap a 3D body where it hurts, describe the pain, and show the doctor a clear report. Made for children, elderly people, and anyone who finds pain hard to explain or is uncomfortable being touched.

![Pain Marker with a marked spot on the lower back](docs/screenshot.png)

**[Try the demo](https://mraittech01-coder.github.io/pain-marker/)**

- Mark several spots, each with an intensity from 1 to 10, pain types and a note
- Turn, zoom and move the body, and mark any side
- Adjust sex, age, height and weight
- Save the report as an image or PDF, or share it where the browser allows
- No account. Marks and notes stay in the browser's local storage and are not sent anywhere

## Run it

Needs Node.js 22 or later.

    git clone https://github.com/mraittech01-coder/pain-marker.git
    cd pain-marker
    npm install
    npm run dev      # open the printed address
    npm test
    npm run build    # static site in dist/, host it anywhere

## Not a medical device

Pain Marker helps people communicate. It does not diagnose, and it has not been clinically validated. Weight is estimated from the body's volume. On a shared device, clear the spots and the note after each person.

## Credits and license

Code: [MIT](LICENSE). The body in `public/body.json` is derived from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base mesh and morph targets (CC0 1.0). 3D rendering by [Three.js](https://threejs.org) (MIT). Typeface: Atkinson Hyperlegible Next (SIL OFL 1.1).

See [CONTRIBUTING.md](CONTRIBUTING.md) to help.
