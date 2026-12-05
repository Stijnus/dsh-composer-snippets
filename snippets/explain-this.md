---
title: Explain this
description: Explain a file or diff in plain language, citing path and line
kind: prompt
tags: [review, docs]
---
Explain this in plain language, for someone who has not read it before.

- Scope: a path or symbol I named, otherwise the working-tree diff, otherwise ask
  me which one and stop.
- Cover what it is and where it lives, what it does, why it exists, and the one
  non-obvious detail a newcomer would trip on.
- Cite path and line for every claim; read what you cite, and never describe a
  file you did not open.
- Separate what the code does from what you infer it is for.
- Under 250 words, no preamble.
