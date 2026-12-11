import json
import os
import re
import shlex
import sys
from fnmatch import fnmatch

SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "fish", "csh", "tcsh"}
WRAPPERS = {"sudo", "env", "command", "exec", "time", "nohup", "nice", "timeout", "xargs", "stdbuf", "builtin", "busybox"}
WRAPPER_VALUED = {"-u", "-I", "-g", "-s", "-k"}
ASSIGNMENT = re.compile(r"\w+=")
NUMBER = re.compile(r"\d+(\.\d+)?[smhd]?")
GIT_VALUED = ("--git-dir", "--work-tree", "--namespace", "-C", "-c")
ENV = re.compile(r"(^|/)\.env([.*][^/]*)?$")
GH_API = re.compile(r"/pulls/\d+/merge|/git/refs/|mergePullRequest|deleteRef")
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
        if token == "(" and segment and segment[-1] == "<":
            segment[-1] = "<("
        elif token and set(token) <= set(";&|()\n"):
            yield piped, segment
            segment = []
            piped = token in ("|", "|&")
        else:
            segment.append(token)
    yield piped, segment


def gh_words(tokens):
    """Arguments après gh, et mots hors options (valeur de -R sautée)."""
    start = next((i for i, t in enumerate(tokens) if os.path.basename(t) == "gh"), None)
    if start is None:
        return [], []
    rest, words, skip = tokens[start + 1:], [], False
    for arg in rest:
        if skip:
            skip = False
        elif arg in ("-R", "--repo"):
            skip = True
        elif not arg.startswith("-"):
            words.append(arg)
    return rest, words


def git_push(tokens):
    start = next((i for i, t in enumerate(tokens) if os.path.basename(t) == "git"), None)
    if start is None:
        return None
    args = tokens[start + 1:]
    while args and args[0].startswith("-"):
        args = args[2:] if args[0] in GIT_VALUED else args[1:]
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
    wrapped, values = False, iter(tokens)
    for token in values:
        base = os.path.basename(token)
        if base in WRAPPERS:
            wrapped = True
        elif ASSIGNMENT.match(token) or (wrapped and (token.startswith("-") or NUMBER.fullmatch(token))):
            if token in WRAPPER_VALUED:
                next(values, None)
        else:
            return base
    return None


def names_env(arg):
    base = os.path.basename(arg)
    if any(c in base for c in "*?["):
        # un joker de shell ne couvre pas un nom caché sauf s'il commence par un point
        return base.startswith(".") and (fnmatch(".env", base) or fnmatch(".env.local", base))
    return bool(ENV.search(arg)) and not arg.endswith(".env.example")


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
    if sum(s.count("u") for s in shorts) >= 2 or "--unrestricted" in args:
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
    if tokens[0] == "$" or tokens[0].startswith("`"):
        return "substitution de commande en position de commande interdite (contenu non analysable)"
    tokens = [p for t in tokens for p in (t.replace("`", " ").split() if "`" in t else [t])]
    word = command_word(tokens)
    if word == "eval":
        return "eval interdit (contenu non analysable)"
    if word in SHELLS and (piped or "<<<" in tokens or "<(" in tokens):
        return "shell alimenté par un pipe, un here-string ou <( ) interdit (contenu non analysable)"
    if word == "git" and any(a == "-c" and b.startswith("alias.") for a, b in zip(tokens, tokens[1:])):
        return "alias git défini en ligne de commande interdit"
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
            if not arg.startswith("-") and arg.lstrip("+").split(":")[-1] in ("main", "refs/heads/main", "heads/main"):
                return "push direct vers main interdit, passe par une PR"
    rest, words = gh_words(tokens)
    if words[:2] == ["pr", "merge"]:
        return "pas de fusion en ligne de commande : fusionne par l'outil de PR, après la relecture décrite dans Workflow"
    if words[:1] == ["api"] and any(GH_API.search(arg) for arg in rest):
        return "fusion ou suppression de branche par gh api interdite"
    if unprotected_search(tokens, word):
        return "recherche récursive sans exclusion des .env : ajoute --exclude=.env* (grep) ou -g '!.env*' (rg, ag, git grep)"
    for i, arg in enumerate(tokens):
        if i and tokens[i - 1] == "--exclude":
            continue
        if names_env(arg):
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
