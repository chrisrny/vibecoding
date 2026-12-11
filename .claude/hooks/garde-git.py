import json
import os
import re
import shlex
import sys
from fnmatch import fnmatch

SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "fish"}
ENV = re.compile(r"(^|/)\.env([.*][^/]*)?$")
GH_API = re.compile(r"/pulls/\d+/merge|/git/refs/")
SHORT_FORCE = re.compile(r"-[a-zA-Z]*f[a-zA-Z]*")
SHORT_DELETE = re.compile(r"-[a-zA-Z]*d[a-zA-Z]*")
RECURSIVE = re.compile(r"-[a-zA-Z]*[rR][a-zA-Z]*|--(dereference-)?recursive")
UNRESTRICTED = re.compile(r"-u+|-U|--(no-ignore\w*|unrestricted|skip-vcs-ignores|untracked|no-index|no-exclude-standard)")
SEARCH_VALUED = {"-e", "--regexp", "-f", "--file", "-g", "--glob", "--iglob", "--exclude", "--exclude-dir",
                 "--include", "--ignore", "-d", "--directories", "-t", "--type", "-T", "--type-not",
                 "-m", "--max-count", "-A", "-B", "-C"}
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


def after(tokens, *words):
    n = len(words)
    for i in range(len(tokens) - n + 1):
        if tuple(tokens[i:i + n]) == words:
            return tokens[i + n:]
    return None


def git_push(tokens):
    start = next((i for i, t in enumerate(tokens) if os.path.basename(t) == "git"), None)
    if start is None:
        return None
    args = tokens[start + 1:]
    while args and args[0].startswith("-"):
        args = args[2:] if args[0] in ("-C", "-c") else args[1:]
    if args and args[0] == "push":
        return args[1:]
    return None


def nested_command(tokens):
    for i, token in enumerate(tokens):
        if os.path.basename(token) in SHELLS:
            rest = tokens[i + 1:]
            for j, arg in enumerate(rest):
                if SHORT_COMMAND.fullmatch(arg):
                    return next((a for a in rest[j + 1:] if not a.startswith("-")), None)
    return None


def command_word(tokens):
    for token in tokens:
        if os.path.basename(token) not in ("sudo", "env", "command", "exec", "time"):
            return os.path.basename(token)
    return None


def covers_project(target):
    target = os.path.expanduser(os.path.expandvars(target))
    if target == "*" or "$" in target or "`" in target:
        return True
    root = os.path.realpath(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
    path = os.path.realpath(target)
    return os.path.commonpath([root, path]) == path


def covers_env(pattern):
    return fnmatch(".env", pattern) and fnmatch(".env.local", pattern)


def is_exclusion(args, word):
    """Vraie exclusion des .env : un motif qui couvre .env et .env.local, pas une inclusion."""
    for i, arg in enumerate(args):
        value = args[i + 1] if i + 1 < len(args) else ""
        if word in ("grep", "egrep", "fgrep"):
            if arg == "--exclude":
                pattern = value
            elif arg.startswith("--exclude="):
                pattern = arg[10:]
            else:
                continue
        elif re.fullmatch(r"--(glob|iglob|ignore)", arg):
            pattern = value
        elif re.match(r"--(glob|iglob|ignore)=", arg):
            pattern = arg.split("=", 1)[1]
        elif arg.startswith("-g") and len(arg) > 2:
            pattern = arg[2:]
        elif arg == "-g":
            pattern = value
        else:
            continue
        negated = re.sub(r"^(!|:!|:\^)", "", pattern)
        if (negated != pattern or word == "ag" or word in ("grep", "egrep", "fgrep")) and covers_env(negated):
            return True
    return False


def search_targets(args):
    positional, has_pattern, skip = [], False, False
    for arg in args:
        if skip:
            skip = False
        elif arg in SEARCH_VALUED:
            skip = True
            has_pattern |= arg in ("-e", "--regexp", "-f", "--file")
        elif arg.startswith("-"):
            has_pattern |= arg.startswith("--regexp=")
        else:
            positional.append(arg)
    return positional if has_pattern else positional[1:]


def rg_unrestricted(args):
    shorts = [a[1:] for a in args if re.fullmatch(r"-[A-Za-z.]+", a)]
    if any(s.count("u") >= 2 for s in shorts) or "--unrestricted" in args:
        return True
    hidden = "--hidden" in args or any("." in s for s in shorts)
    return hidden and any(re.fullmatch(r"--no-ignore[-a-z]*", a) for a in args)


def grep_recursive(args):
    if any(RECURSIVE.fullmatch(a) for a in args) or "--directories=recurse" in args:
        return True
    return any(a == "-d" and i + 1 < len(args) and args[i + 1] == "recurse" for i, a in enumerate(args))


def unprotected_search(tokens, word):
    """Recherche récursive sans exclusion des .env, dont la cible couvre la racine du dépôt."""
    marker = "grep" if word == "git" else word
    if word == "git" and "grep" not in tokens:
        return False
    if word not in ("grep", "egrep", "fgrep", "rg", "ag", "git"):
        return False
    start = next(i for i, t in enumerate(tokens) if (t if word == "git" else os.path.basename(t)) == marker)
    args = tokens[start + 1:]
    if word in ("grep", "egrep", "fgrep"):
        risky = grep_recursive(args)
    elif word == "rg":
        risky = rg_unrestricted(args)
    else:
        risky = any(UNRESTRICTED.fullmatch(a) for a in args)
    if not risky or is_exclusion(args, word):
        return False
    targets = search_targets(args)
    return not targets or any(covers_project(t) for t in targets)


def check(tokens, piped=False):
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
    if after(tokens, "gh", "pr", "merge") is not None:
        return "pas de fusion en ligne de commande : fusionne par l'outil de PR, après la relecture décrite dans Workflow"
    api = after(tokens, "gh", "api")
    if api is not None and any(GH_API.search(arg) for arg in api):
        return "fusion ou suppression de branche par gh api interdite"
    if unprotected_search(tokens, word):
        return "recherche récursive sans exclusion des .env : ajoute --exclude=.env* (grep) ou -g '!.env*' (rg, ag, git grep)"
    for i, arg in enumerate(tokens):
        if i and tokens[i - 1] == "--exclude":
            continue
        if ENV.search(arg) and not arg.endswith(".env.example"):
            return f"accès à {arg} interdit (secrets)"
    nested = nested_command(tokens)
    if nested:
        return analyze(nested)
    return None


def analyze(command):
    for piped, tokens in segments(command):
        reason = check(tokens, piped)
        if reason:
            return reason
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
        command = tool_input.get("command")
    except (ValueError, KeyError, TypeError, AttributeError):
        return 0
    try:
        if name in ("Read", "Grep", "Glob"):
            reason = read_tool_reason(name, tool_input)
        elif isinstance(command, str):
            reason = analyze(command)
        else:
            return 0
    except Exception as error:
        reason = f"analyse impossible ({type(error).__name__}), refusé par prudence"
    if reason:
        print(f"Bloqué par garde-git : {reason}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
