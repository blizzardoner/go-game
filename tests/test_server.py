import unittest

from server import format_analysis_response, gtp_to_point, validate_payload


class CoordinateTests(unittest.TestCase):
    def test_gtp_coordinates_skip_i_and_count_rows_from_bottom(self):
        self.assertEqual(gtp_to_point("E5", 9), 40)
        self.assertEqual(gtp_to_point("D4", 9), 48)
        self.assertEqual(gtp_to_point("T19", 19), 18)
        self.assertIsNone(gtp_to_point("pass", 19))

    def test_payload_accepts_supported_sizes_and_rejects_invalid_size(self):
        payload = validate_payload({
            "size": 13,
            "level": "strong",
            "komi": 7.5,
            "moves": [{"color": "black", "move": "G7"}],
        })
        self.assertEqual(payload["moves"], [["B", "G7"]])
        with self.assertRaisesRegex(ValueError, "size"):
            validate_payload({"size": 11, "moves": []})

    def test_analysis_response_uses_root_evaluation_and_ownership(self):
        response = {
            "moveInfos": [{"move": "E5", "visits": 88, "winrate": 0.61, "scoreLead": 2.1}],
            "rootInfo": {"winrate": 0.58, "scoreLead": 1.4, "currentPlayer": "B"},
            "ownership": [0.8, -0.5, 0.0, 0.2],
        }
        self.assertEqual(format_analysis_response(response, 9), {
            "point": 40,
            "gtp": "E5",
            "visits": 88,
            "winrate": 0.58,
            "scoreLead": 1.4,
            "currentPlayer": "B",
            "ownership": [0.8, -0.5, 0.0, 0.2],
        })


if __name__ == "__main__":
    unittest.main()
