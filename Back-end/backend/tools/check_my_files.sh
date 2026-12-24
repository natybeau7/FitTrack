#!/bin/bash
# Checks that you only changed files that belong to your assignment.
#
# Run it from the repository root, before you create a Pull Request:
#     bash backend/tools/check_my_files.sh 2
# (use your collaborator number: 1 Auth, 2 Workouts, 3 Nutrition, 4 Progress/Dashboard)

number="$1"
list="backend/tools/allowed_files_${number}.txt"

if [ ! -f "$list" ]; then
    echo "Usage: bash backend/tools/check_my_files.sh <1|2|3|4>   (run it from the repository root)"
    exit 1
fi

# Files changed on your branch compared with main, plus files you changed but did not commit yet
changed=$( (git diff --name-only main...HEAD; git diff --name-only; git ls-files --others --exclude-standard) | sort -u )

problems=0
for file in $changed; do
    if ! grep -qx "$file" "$list"; then
        echo "NOT YOURS:  $file"
        problems=$((problems + 1))
    fi
done

if [ "$problems" -eq 0 ]; then
    echo "OK - every changed file belongs to collaborator $number."
else
    echo ""
    echo "$problems file(s) are outside your assignment. Undo those changes, or ask the integration lead first."
    exit 1
fi
