# fastfetch in a box as wide as the window (118 columns at most): config.jsonc writes the
# borders at column 118, they are brought back to the real width and values are right-aligned.
function fastfetch
    set -l w (math "min($COLUMNS, 118)")
    command fastfetch --pipe false --separator \x1f $argv | LC_ALL=C.UTF-8 gawk -v W=$w -F'\x1f' '
        BEGIN { dash = sprintf("%*s", W - 2, ""); gsub(/ /, "─", dash) }
        { gsub(/\x1b\[118G/, "\x1b[" W "G") }
        /╭─/ { sub(/╭─+╮/, "╭" dash "╮"); print; next }
        /╰─/ { sub(/╰─+╯/, "╰" dash "╯"); print; next }
        NF == 2 { v = $2; gsub(/\x1b\[[0-9;]*m/, "", v); printf "%s\x1b[%dG%s\n", $1, W - 1 - length(v), $2; next }
        1'
end
