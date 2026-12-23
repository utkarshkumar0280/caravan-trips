"""Ask Caravan: a helper that reads your trip and may write a draft (ADR-0019).

The rule that matters most: **nothing here can save, send, pay or delete.** There is no
such tool. The most the model can do is fill in a draft, and only a person's press on
"Add it" turns that into an expense, through the same door as any other expense.
"""

import os

# The library greets us in the log, and asks its own website whether it is the newest.
# This app only talks to the services that we chose.
os.environ.setdefault("PYDANTIC_AI_NO_BANNER", "1")
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")
