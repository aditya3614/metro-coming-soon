# Metro recording

`subway-original.mp3`: "subway train passing (seamless)" by msx2plus, CC0 1.0
https://freesound.org/people/msx2plus/sounds/678348/

`public/metro/subway.mp3` is made from it. `clean.mjs` lowers the steady background, keeps the
wheels and rumble, and wraps the loop with half a second of itself at each end.

    ffmpeg -i subway-original.mp3 -ac 2 -ar 48000 -f f32le in.raw
    node clean.mjs in.raw out.raw
    ffmpeg -f f32le -ac 2 -ar 48000 -i out.raw -b:a 192k ../../../public/metro/subway.mp3
