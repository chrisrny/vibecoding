import json
import os
import re
import shlex
import sys

SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "fish"}
ENV = re.compile(r"(^|/)\.env([.*][^/]*)?$")
GH_API = re.compile(r"/pulls/\d+/merge|/git/refs/")
SHORT_FORCE = re.compile(r"-[a-zA-Z]*f[a-zA-Z]*")
SHORT_DELETE = re.compile(r"-[a-zA-Z]*d[a-zA-Z]*")
SHORT_COMMAND = re.compile(r"-[a-zA-Z]*c[a-zA-Z]*")


def segments(command):
    command = command.replace("\\\n", " ").replace("\n", ";")
    try:
        lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
        lexer.whitespace_split = True
        lexer.commenters = ""
        tokens = list(lexer)
    except ValueError:
        tokens = re.findall(r"[;&|()]+|[^\s;&|()]+", command)
    segment = []
    piped = False
    for token in tokens:
        if token and set(token) <= set(";&|()\n"):
            yield piped, segment
            segment = []
            piped = token in ("|", "|&")
        else:
            segment.append(token)
    yield piped, segment


def apres(tokens, *mots):
    n = len(mots)
    for i in range(len(tokens) - n + 1):
        if tuple(tokens[i:i + n]) == mots:
            return tokens[i + n:]
    return None


def git_push(tokens):
    debut = next((i for i, t in enumerate(tokens) if os.path.basename(t) == "git"), None)
    if debut is None:
        return None
    args = tokens[debut + 1:]
    while args and args[0].startswith("-"):
        args = args[2:] if args[0] in ("-C", "-c") else args[1:]
    if args and args[0] == "push":
        return args[1:]
    return None


def sous_commande(tokens):
    for i, token in enumerate(tokens):
        if os.path.basename(token) in SHELLS:
            reste = tokens[i + 1:]
            for j, arg in enumerate(reste):
                if SHORT_COMMAND.fullmatch(arg):
                    return next((a for a in reste[j + 1:] if not a.startswith("-")), None)
    return None


def command_word(tokens):
    for token in tokens:
        if os.path.basename(token) not in ("sudo", "env", "command", "exec", "time"):
            return os.path.basename(token)
    return None


def motif(tokens, piped=False):
    if not tokens:
        return None
    word = command_word(tokens)
    if word == "eval":
        return "eval interdit (contenu non analysable)"
    if word in SHELLS and (piped or "<<<" in tokens):
        return "shell alimenté par un pipe ou un here-string interdit (contenu non analysable)"
    args = git_push(tokens)
    if args is not None:
        for arg in args:
            if arg.startswith(("--force", "+")) or SHORT_FORCE.fullmatch(arg):
                return "push forcé interdit"
            if arg in ("--mirror", "--all", "--prune"):
                return f"push {arg} interdit (touche main ou supprime des branches distantes)"
            if arg == "--delete" or SHORT_DELETE.fullmatch(arg) or (len(arg) > 1 and arg.startswith(":")):
                return "suppression de branche distante interdite"
        for arg in args:
            if not arg.startswith("-") and arg.lstrip("+").split(":")[-1] in ("main", "refs/heads/main"):
                return "push direct vers main interdit, passe par une PR"
    if apres(tokens, "gh", "pr", "merge") is not None:
        return "pas de fusion en ligne de commande : fusionne par l'outil de PR, après la relecture décrite dans Workflow"
    api = apres(tokens, "gh", "api")
    if api is not None and any(GH_API.search(arg) for arg in api):
        return "fusion ou suppression de branche par gh api interdite"
    for arg in tokens:
        if ENV.search(arg) and not arg.endswith(".env.example"):
            return f"accès à {arg} interdit (secrets)"
    imbriquee = sous_commande(tokens)
    if imbriquee:
        return analyser(imbriquee)
    return None


def analyser(command):
    for piped, tokens in segments(command):
        raison = motif(tokens, piped)
        if raison:
            return raison
    return None


def read_tool_reason(name, tool_input):
    # pour Grep, "pattern" est une regex : seuls path et glob désignent des fichiers
    keys = ("path", "glob") if name == "Grep" else ("file_path", "path", "pattern")
    for key in keys:
        value = tool_input.get(key)
        if isinstance(value, str) and ENV.search(value) and not value.endswith(".env.example"):
            return f"accès à {value} interdit (secrets)"
    return None


def main():
    try:
        data = json.load(sys.stdin)
        name, tool_input = data.get("tool_name"), data["tool_input"]
        if name in ("Read", "Grep", "Glob"):
            raison = read_tool_reason(name, tool_input)
        else:
            raison = analyser(tool_input["command"])
    except (ValueError, KeyError, TypeError, AttributeError):
        return 0
    if raison:
        print(f"Bloqué par garde-git : {raison}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
