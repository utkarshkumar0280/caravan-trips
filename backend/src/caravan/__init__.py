"""Caravan Trips backend (ADR-0018).

Three layers with one-way imports, the same shape the Java modules had:

    domain  <-  persistence  <-  api

``domain`` is plain Python with no web or database code, so the AI features
can import the same money and split rules later without dragging in FastAPI
or MongoDB. ``tests/test_layers.py`` fails the build if an import goes the
wrong way.
"""
