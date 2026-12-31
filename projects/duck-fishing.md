---
title: Duck fishing
date: 2026-02-26
year: 1
summary: One of four stalls in a 3D carnival made by a team of five. Cast a line into a paddling pool, hook a duck and keep hold of it while it fights back.
tags: C++, OpenGL, Team
role: The fishing stall
team: Five people
time: About a week
tools: C++, OpenGL
madefor: A school group project
image: images/work/duck-fishing.webp
video: video/fishing.mp4
link: index.html#fishing
linkLabel: Try the catch minigame
---

The carnival has a park in the middle and four stalls to walk into: basketball, shooting, skeeball and fishing. I made the fishing stall.

<video src="video/fishing.mp4" autoplay muted loop playsinline controls></video>

## My part

I wrote most of the code for the stall and set up its tent. My teammates made the other stalls and the park.

- **The host** explains the rules one letter at a time, and says something different at the end depending on your score.
- **Casting** charges while you hold the mouse button. The longer you hold, the further the bobber flies.
- **The ducks** come in three sizes and wander around the pool, picking a new direction every five seconds.
- **The catch** is a tug of war. Hold to move your bar right, let go and it slides left, and keep it over the duck's marker to reel it in.

## Making bigger ducks harder

Your line starts with 20 points on it. It gains 15 a second while your bar is over the marker and loses 10 a second while it isn't. A small duck needs 80 points, a medium one 110 and a big one 140. Bigger ducks are worth more too, at one, two and three points.

The duck rises out of the pool as you reel, so you can tell how you're doing without looking at the bar.

## The browser version

The minigame on the homepage uses those same numbers. The pictures behind it are the original game, saved at 16 points of the reel.
