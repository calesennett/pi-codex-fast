# Codex Fast

Choose **Fast** (`priority`), **Ultrafast** (`ultrafast`), or **Off** in the composer or via **Cmd+K** → **Toggle Fast mode** / **Toggle Ultrafast mode**. Only eligible OpenAI and OpenAI Codex requests get a service tier. Off and unsupported modes leave the request unchanged.

Set a default in **Settings → Speed mode** at Global, Project, or Session. You can override individual providers, for example to keep a personal account Off while using Fast for work. Choose **Default** to clear a provider override.

The nearest setting wins: Session → Project → Global. The first change in the composer copies the inherited settings into the session. It changes the current provider’s override if one exists, otherwise the session default. It never edits the parent.
