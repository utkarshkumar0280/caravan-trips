"""One sort order for member ids, shared with the web app (ADR-0002).

When two people tie for the last paisa, it goes to the id that sorts first.
The web app compares strings with JavaScript's ``<``, which compares UTF-16
code units. Python's own ``<`` compares Unicode code points instead. The two
agree for nearly every id, but not for characters above U+FFFF (most emoji)
against characters from U+E000 to U+FFFF. Encoding the id as UTF-16 big
endian and comparing the bytes gives exactly the JavaScript order.
"""

from collections.abc import Iterable, Mapping


def utf16_key(member_id: str) -> bytes:
    """Sort key that orders strings the way JavaScript's ``<`` does."""
    return member_id.encode("utf-16-be", "surrogatepass")


def sorted_ids(ids: Iterable[str]) -> list[str]:
    return sorted(ids, key=utf16_key)


def sorted_by_id[V](values: Mapping[str, V]) -> dict[str, V]:
    """A copy of the mapping with its keys in the shared order, like Java's ``TreeMap``."""
    return {member_id: values[member_id] for member_id in sorted_ids(values)}
