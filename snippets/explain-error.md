---
title: Explain an error
description: Diagnose one error message and propose the smallest safe fix
kind: prompt
tags: [debugging]
aliases: [explain, why]
---
Explain this error and propose a fix:

```
<paste the error here>
```

- Explain the mechanism that produces it, not just the symptom.
- Name the file and line in this workspace that is most likely responsible.
- Propose the smallest safe fix and any test that would prove it.
- List alternatives only if the first fix is genuinely ambiguous.
