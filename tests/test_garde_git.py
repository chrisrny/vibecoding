import json
import subprocess
import sys
import unittest
from fnmatch import fnmatch
from pathlib import Path

CONFIG = Path(__file__).resolve().parent.parent / ".claude"
SCRIPT = CONFIG / "hooks" / "garde-git.py"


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
            "sed -n p .env",
            "awk 1 .env",
            "/usr/bin/sed -n p config/.env.local",
            'bash -c "git push origin main"',
            "sh -c 'cat .env'",
            'zsh -c "gh pr merge 3"',
            'bash -lc "git status && git push -f"',
            """bash -c "sh -c 'git push origin main'" """,
            "git push origin --delete feature/x",
            "git push origin -d feature/x",
            "git push origin :feature/x",
            "git push origin +feature/x",
            "git push --mirror",
            "git status\ngit push origin main",
            'bash -c "echo ok\ngit push -f"',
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
            "git push -u origin feature/x",
            "sed -n p .env.example",
            'bash -c "echo ok"',
            'sh -c "cat .env.example"',
        ]:
            with self.subTest(cmd=cmd):
                self.assertEqual(commande(cmd).returncode, 0)

    def test_permissions_de_lecture(self):
        regles = json.loads((CONFIG / "settings.json").read_text())["permissions"]["deny"]
        motifs = [r.removeprefix("Read(./").removesuffix(")") for r in regles]
        for nom, interdit in [
            (".env", True),
            (".env.local", True),
            (".env.development.local", True),
            (".env.production", True),
            (".env.development", True),
            (".env.test", True),
            (".env.example", False),
        ]:
            with self.subTest(nom=nom):
                self.assertEqual(any(fnmatch(nom, m) for m in motifs), interdit)

    def test_json_invalide(self):
        self.assertEqual(lancer("pas du json").returncode, 0)


if __name__ == "__main__":
    unittest.main()
