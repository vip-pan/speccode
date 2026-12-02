# demo.sh — the scripted session behind docs/assets/demo.gif (sourced by docs/assets/demo.tape)
# Every "command" is a slash-named shell function: after Enter it rewrites its own line into the
# prompt shape, then prints the output. Nothing is typed into the recording except the real commands, plus the one-line setup.
# The outputs match the transcript of both READMEs; the applying line is a static hint line, never typed.
# No version and no test count appears in the picture; arrows are spelled -> (the font lacks U+2192).
export PS1='\$ '
function /speccode:init() { printf '\033[A\033[2K$ /speccode:init\n'; printf '\033[32m✓\033[0m config ready: pr_tool=gh, worktree_dir=.speccode/worktrees\n'; }
function /speccode:creating-feature() { printf '\033[A\033[2K$ /speccode:creating-feature\n'; printf '\033[32m✓\033[0m feature/7c3e9b1a-checkout-api in its own worktree, checklist committed\n'; }
function /speccode:creating-worktree() { printf '\033[A\033[2K$ /speccode:creating-worktree\n'; printf '\033[32m✓\033[0m worktree/7c3e9b1a-checkout-api in its own worktree, baseline tests green\n'; }
function /speccode:proposing() { printf '\033[A\033[2K$ /speccode:proposing\n'; printf '\033[32m✓\033[0m proposal/design/specs/tasks committed on save\n$ /speccode:applying  \033[32m✓\033[0m implemented, ticked, reviewed\n'; }
function /speccode:status() { printf '\033[A\033[2K$ /speccode:status\n'; printf '  feature/7c3e9b1a-checkout-api   1 sub-change · in_progress · no pending confirmations\n'; }
function /speccode:finishing-worktree() { printf '\033[A\033[2K$ /speccode:finishing-worktree\n'; printf '\033[32m✓\033[0m squashed with Speccode-Sub trailer, checklist row -> done\n'; }
function /speccode:finishing-feature() { printf '\033[A\033[2K$ /speccode:finishing-feature\n'; printf '\033[32m✓\033[0m checklist archived, PR opened -> main\n'; }
clear
