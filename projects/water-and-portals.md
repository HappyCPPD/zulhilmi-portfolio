---
title: Water and portals
date: 2026-12-09
year: 2
summary: A set of shaders written in HLSL for Unity. There's a sea with foam around the rocks, two portals you can see through and a ball that shows through walls.
tags: Unity, Shaders, Solo
role: Shaders and the C# behind them
team: Just me
tools: Unity, HLSL, C#
madefor: Shader programming, year 2
image: images/work/water-and-portals.webp
play: water
---

You can change the water above with the sliders. Turn on the noise view to see what's bending the waves.

## The shaders

- **Water.** Three layers of waves move the surface up and down. Noise bends them so the lines don't look straight. Where the water is shallow the shader adds foam, by comparing the surface with the depth of whatever is behind it.
- **Portals.** Each one has a second camera that follows you from the other side. The shader puts that camera's picture inside the frame. I followed Sebastian Lague's portal setup for the cameras.
- **Seeing through walls.** The ball is drawn twice. The first time only draws the part that's hidden, in one flat colour.
- **Lights and shadows.** My lighting shader takes up to eight lights. The shadows come from depth maps I render myself for each light.
- **Neon.** A bright centre with a glow that fades out with distance.

I used Gemini and Claude to help me understand noise, fix bugs and write some of the code.

## The browser version

The water uses the same steps as my HLSL, moved to WebGL. The night, the island and the moon were added for this page. The neon and the shadow maps are only in the Unity project.
