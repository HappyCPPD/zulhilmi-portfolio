---
title: Quiz database
date: 2026-07-27
year: 2
summary: A quiz you play in the console, with every question, answer and score kept in a MySQL database.
tags: C++, Databases, Solo
role: Database design and code
team: Just me
tools: C++, MySQL
madefor: Game database management, year 2
image: images/work/quiz-database.webp
---

Pick a topic and you get five random questions. The game tells you why each answer is right or wrong, then saves how you did.

## The tables

There are eight of them. A question can belong to more than one topic, so those two are joined by a table in between. Every answer you give is saved too, which is what makes the statistics possible.

![The eight tables and how they connect, from accounts and players to questions, answers and responses](images/work/quiz-tables.webp)

## What it does

- **Four kinds of user.** Guests can only play. Students, teachers and admins log in, and each can do a bit more than the last.
- **Statistics.** You can look up the highest scores, the hardest questions and how often each answer gets picked.
- **Safer queries.** What people type goes into the database through prepared statements, and passwords are hashed with SHA-256.

![The statistics menu showing the three hardest questions](images/work/quiz-analytics.webp)

I started from a sample program my teacher gave us that could add, read, change and delete records.
