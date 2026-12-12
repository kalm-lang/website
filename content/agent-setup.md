Use the Kalm skill to give your coding agent a repeatable workflow for writing, reviewing, and checking Kalm. It starts with your project's installed version and opens the documentation that applies to the task.

## Install the skill

1. Save the [Kalm skill](/skills/kalm/SKILL.md) as `kalm/SKILL.md` in your agent's project skills directory. For Codex, use `.agents/skills/kalm/SKILL.md`. For other clients, use the directory documented by your client.
2. Start a fresh session in the project and ask: “Use the Kalm skill. Identify this project's Kalm version and source style, then tell me how you would check it.”
3. Check that the answer cites the matching specification and names the existing project check. If the toolchain is missing, the agent should say so.

The skill contains instructions and documentation links. It has no installer, scripts, or permissions to grant. Keep the file in your project if you want teammates to use the same instructions.

## Use a link instead

Give your agent the [standalone Markdown guide](/agent.md) and ask it to follow the Kalm workflow. It includes the full instructions and a sitemap with direct links to raw Markdown.

Rendered docs use URLs such as `/docs/quick-start/`. The matching Markdown is at `/docs/quick-start.md`. The [site map](/sitemap/) lists both forms.

## Connect a custom agent

Use [llms.txt](/llms.txt) for a compact list of links, or the [JSON index](/agent-index.json) to look up documents by heading or specification edition. Each JSON entry has a direct Markdown URL and a content hash, so you can refresh cached pages only when the source changes.
