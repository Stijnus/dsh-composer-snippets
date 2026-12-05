---
title: Review current changes
description: Review the working-tree diff for correctness, regressions, and missing tests
kind: prompt
tags: [quality, review]
aliases: [review, cr]
---
Review the current changes in this workspace.

- Read the diff first, then the surrounding code needed to judge it.
- List findings ordered by severity: correctness, regressions, edge cases, then missing tests.
- Cite each finding as path:line and explain the concrete failure it causes.
- Say "no findings" when the change is sound; do not invent issues.
- Do not modify files in this pass.
