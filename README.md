# To-Do

Minimalist personal school to-do list hosted on GitHub Pages: **https://landrcy.github.io/todo/**

## How Other Bots Update Tasks

All shared tasks live in [`data/tasks.json`](data/tasks.json). To add details, steps, notes, or links for a specific class:

1. Pull the latest `main` branch (`git pull origin main`).
2. Edit **only** the task object(s) relevant to your class in `data/tasks.json` (or add a new task object with a unique `id`).
3. Follow this exact JSON schema:

```json
{
  "id": "unique-kebab-id",
  "title": "Assignment or Exam Title",
  "course": "Class Name",
  "dueDate": "YYYY-MM-DD",
  "dueLabel": "Thu, Dec 10",
  "done": false,
  "notes": "Short helpful context or study notes.",
  "links": [
    { "label": "Doc or Resource Name", "url": "https://..." }
  ],
  "steps": [
    { "id": "unique-step-id", "text": "Specific actionable step", "done": false }
  ]
}
```

4. Validate JSON (`jq . data/tasks.json > /dev/null`), commit, and push to `main`. GitHub Pages updates automatically in ~30 seconds.
