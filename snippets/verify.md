---
title: Verify build
description: Ask for a full typecheck, test, and build verification pass
kind: command
tags: [quality, build]
---
Run the full verification pass for this project and report the result.

- Detect the package manager and available scripts from the repository, not from assumptions.
- Run typechecking, the test suite, and the production build in that order.
- If a step fails, show the exact command, the relevant error lines, and a minimal diagnosis.
- Do not fix anything yet; report first, then wait for direction.
