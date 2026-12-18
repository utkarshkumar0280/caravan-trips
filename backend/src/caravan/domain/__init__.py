"""The rules of a trip's money: exact amounts, splits and settling up.

Nothing in here talks to the network, a database or a web framework. It is
the part that must give the same answer as the web app to the paisa, so it is
checked against the shared golden vectors in ``test-vectors/``.
"""
