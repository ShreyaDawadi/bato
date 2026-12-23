"""Compares place names by how they sound.

People write one stop in many ways: Koteshwor, Koteswar, कोटेश्वर. Every name is
turned into a "key": Latin letters only, with spellings of the same sound made
equal. Two keys are then compared letter by letter, so typing mistakes are fine.
"""
import re
import unicodedata
from functools import lru_cache

from rapidfuzz import fuzz

# Letters, digits and Devanagari with its vowel signs, which \w leaves out.
WORD = re.compile(r"[0-9A-Za-z\u00c0-\u024f\u0900-\u0963\u0966-\u096f\u0971-\u097f]+")

_CONSONANTS = dict(zip(
    "कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह",
    "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h".split(),
))
_VOWELS = dict(zip("अआइईउऊऋएऐओऔ", "a a i i u u ri e ai o au".split()))
_VOWEL_SIGNS = dict(zip("ािीुूृेैोौ", "a i i u u ri e ai o au".split()))
_VIRAMA = "्"

# Words that say what kind of place it is. People add and drop them freely.
_KINDS = {"cok", "bus", "park", "buspark", "stop", "bustop", "station", "stesan", "stand", "bisauni", "tempo"}

# English words and their Nepali counterparts, where the sound does not help.
_SAME = {"विमानस्थल": "airport", "एयरपोर्ट": "airport", "अस्पताल": "hospital", "मन्दिर": "mandir", "बसपार्क": "bus park"}

# Lowest score that is still worth suggesting, and the score for a part of a name.
MIN_SCORE = 80.0
PART_SCORE = 85.0


def clean(text: str) -> str:
    """One way to store each letter, without invisible joiners and apostrophes."""
    text = unicodedata.normalize("NFC", text)
    return re.sub("[\u200b-\u200d\ufeff'’]", "", text)


def words(text: str) -> list[str]:
    return WORD.findall(clean(text))


def to_latin(word: str) -> str:
    """कलंकी -> kalanki. Latin letters stay as they are."""
    out: list[str] = []
    for i, letter in enumerate(word):
        if letter in _CONSONANTS:
            out.append(_CONSONANTS[letter])
            following = word[i + 1 : i + 2]
            # A consonant carries an "a", but not at the end of a word.
            if following and following != _VIRAMA and following not in _VOWEL_SIGNS:
                out.append("a")
        elif letter in _VOWELS:
            out.append(_VOWELS[letter])
        elif letter in _VOWEL_SIGNS:
            out.append(_VOWEL_SIGNS[letter])
        elif letter in "ंँ":
            out.append("n")
        elif "०" <= letter <= "९":
            out.append(str(ord(letter) - ord("०")))
        elif not "\u0900" <= letter <= "\u097f":
            out.append(letter)
    return "".join(out)


_SOUNDS = [
    (re.compile(pattern), replacement)
    for pattern, replacement in [
        (r"ch(?:owk|wok|ock|oke|ouk|auk|ok)$", "cok"),
        (r"^x|(?<=[a-z])x", "ch"),
        (r"chh|ch", "c"),
        (r"sh", "s"),
        (r"ph", "f"),
        (r"([kgjtdb])h", r"\1"),
        (r"[vw]", "b"),
        (r"z", "j"),
        (r"[ao]u", "o"),  # Baudha, Boudha
        (r"sb[ao]r", "sbar"),  # Koteshwor, Koteshwar
        (r"ee", "i"),
        (r"oo", "u"),
        (r"m(?=[bp])", "n"),
        (r"(.)\1+", r"\1"),
    ]
]


@lru_cache(maxsize=20_000)
def sound(word: str) -> str:
    """The key of one word."""
    key = unicodedata.normalize("NFKD", to_latin(word).lower())
    key = "".join(letter for letter in key if not unicodedata.combining(letter))
    for pattern, replacement in _SOUNDS:
        key = pattern.sub(replacement, key)
    return key


@lru_cache(maxsize=20_000)
def sounds(name: str) -> tuple[str, ...]:
    found = [part for word in words(name) for part in _SAME.get(word, word).split()]
    return tuple(key for key in map(sound, found) if key)


def without_kind(keys: tuple[str, ...]) -> tuple[str, ...]:
    """Drops "Chowk" or "Bus Park" from the end, unless nothing else is left."""
    end = len(keys)
    while end > 0 and keys[end - 1] in _KINDS:
        end -= 1
    return keys[:end] or keys


def is_only_kind(name: str) -> bool:
    """True for names such as "Bus stop" that say nothing about the place."""
    return all(key in _KINDS or key == "scol" for key in sounds(name))


@lru_cache(maxsize=50_000)
def similarity(asked: str, name: str) -> float:
    """0 to 100. 100 = the same name, up to spelling."""
    a, b = sounds(asked), sounds(name)
    if not a or not b:
        return 0.0
    if "".join(a) == "".join(b):
        return 100.0
    short_a, short_b = without_kind(a), without_kind(b)
    # Two stops can differ only in the kind ("Balkot", "Balkot Chowk"), so not quite 100.
    best = max(fuzz.ratio("".join(a), "".join(b)), min(98.0, fuzz.ratio("".join(short_a), "".join(short_b))))
    # "Baneshwor" is a part of "Naya Baneshwor".
    is_part = len(short_a) < len(b) and all(
        len(key) >= 3 and any(fuzz.ratio(key, other) >= 90 for other in b) for key in short_a
    )
    return max(best, PART_SCORE) if is_part else best
