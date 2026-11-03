"""Checks for confirmed.json path collisions."""

from __future__ import annotations

import unittest

from train import validate_confirmed_rows


class ValidateConfirmedRowsTest(unittest.TestCase):
    def test_accepts_unique_crops(self) -> None:
        validate_confirmed_rows(
            [
                {"crop": "a.ppm", "class": "white"},
                {"crop": "b.ppm", "class": "empty"},
            ]
        )

    def test_rejects_duplicate_crop(self) -> None:
        with self.assertRaisesRegex(ValueError, "duplicate crop"):
            validate_confirmed_rows(
                [
                    {"crop": "a.ppm", "class": "white"},
                    {"crop": "a.ppm", "class": "white"},
                ]
            )

    def test_rejects_conflicting_labels(self) -> None:
        with self.assertRaisesRegex(ValueError, "conflict"):
            validate_confirmed_rows(
                [
                    {"crop": "a.ppm", "class": "empty"},
                    {"crop": "a.ppm", "class": "white"},
                ]
            )


if __name__ == "__main__":
    unittest.main()
