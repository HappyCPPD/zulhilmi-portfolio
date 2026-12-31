---
title: Horror room
date: 2026-02-10
year: 1
summary: A first-person room to explore by torchlight. Collect three presents before your battery runs out, and find out who you saved.
tags: C++, OpenGL, Solo
role: Everything on top of the school's framework
team: Just me
tools: C++, OpenGL
madefor: A graphics assignment
image: images/work/horror-room.webp
video: video/horror.mp4
link: index.html#horror
linkLabel: Move the torch yourself
---

You start behind a television's static with one line of text, "I doubt you can save them." Then you're in the building with a torch and a counter that says 0/3.

<video src="video/horror.mp4" autoplay muted loop playsinline controls></video>

## My part

I built the scene and its gameplay in C++ and OpenGL:

- **A torch with a battery.** It's a spotlight that follows the camera. The battery drains only while the torch is on, and an icon shows how much is left.
- **Doors** that slide open when you press the button next to them.
- **Presents** to find and collect, with a counter that keeps track.
- **A start screen** with television static.

## Credits

The room is a fan tribute to Five Nights at Freddy's by Scott Cawthon, and one of its characters appears in the full version. It was made for school and isn't for sale.

The homepage version uses two pictures from the game, one with the torch off and one with it on. Your pointer uncovers the second one.
