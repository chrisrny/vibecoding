import json
import subprocess
import sys
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent.parent / ".claude" / "hooks" / "garde-git.py"


def lancer(stdin):
    return subprocess.run(
        [sys.executable, str(SCRIPT)], input=stdin, capture_output=True, text=True
    )


def commande(cmd):
    return lancer(json.dumps({"tool_input": {"command": cmd}}))


class TestGardeGit(unittest.TestCase):
    def test_bloque(self):
        for cmd in [
            "git push origin main",
            "git push origin HEAD:main",
            "git push --force origin feature/x",
            "git push -f",
            "gh pr merge 3 --squash",
            "cat .env",
            "head -3 .env.local",
        ]:
            with self.subTest(cmd=cmd):
                resultat = commande(cmd)
                self.assertEqual(resultat.returncode, 2)
                self.assertIn("Bloqué par garde-git : ", resultat.stderr)

    def test_autorise(self):
        for cmd in [
            "git status",
            "git push -u origin feature/main-menu",
            "cat .env.example",
            "git push origin feature/x",
        ]:
            with self.subTest(cmd=cmd):
                self.assertEqual(commande(cmd).returncode, 0)

    def test_json_invalide(self):
        self.assertEqual(lancer("pas du json").returncode, 0)


if __name__ == "__main__":
    unittest.main()
